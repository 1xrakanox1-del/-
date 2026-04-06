// Matrix Background Effect
const canvas = document.getElementById('matrix');
const ctx = canvas.getContext('2d');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

const katakana = 'アァカサタナハマヤャラワガザダバパイィキシチニヒミリヰギジヂビピウゥクスツヌフムユュルグズブヅプエェケセテネヘメレヱゲゼデベペオォコソトノホモヨョロヲゴゾドボポヴッン';
const latin = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const nums = '0123456789';
const alphabet = katakana + latin + nums;

const fontSize = 16;
const columns = canvas.width / fontSize;

const rainDrops = [];

for (let x = 0; x < columns; x++) {
    rainDrops[x] = 1;
}

const draw = () => {
    ctx.fillStyle = 'rgba(10, 10, 10, 0.05)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0F0';
    ctx.font = fontSize + 'px monospace';

    for (let i = 0; i < rainDrops.length; i++) {
        const text = alphabet.charAt(Math.floor(Math.random() * alphabet.length));
        ctx.fillText(text, i * fontSize, rainDrops[i] * fontSize);

        if (rainDrops[i] * fontSize > canvas.height && Math.random() > 0.975) {
            rainDrops[i] = 0;
        }
        rainDrops[i]++;
    }
};

setInterval(draw, 30);

// Resize handler
window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
});

// Current Time Update
function updateTime() {
    const now = new Date();
    const timeString = now.toLocaleTimeString('en-US', { 
        hour12: false, 
        hour: '2-digit', 
        minute: '2-digit', 
        second: '2-digit' 
    });
    document.getElementById('currentTime').textContent = timeString;
}

setInterval(updateTime, 1000);
updateTime();

// Load Tools
async function loadTools() {
    try {
        const response = await fetch('/api/tools');
        const tools = await response.json();
        
        const toolsGrid = document.getElementById('toolsGrid');
        const toolSelect = document.getElementById('toolSelect');
        
        toolsGrid.innerHTML = '';
        toolSelect.innerHTML = '<option value="">-- SELECT TOOL --</option>';
        
        tools.forEach(tool => {
            // Add to grid
            const toolCard = document.createElement('div');
            toolCard.className = 'tool-card';
            const statusClass = tool.installed ? 'installed' : 'not-installed';
            const statusText = tool.installed ? 'READY' : 'NOT INSTALLED';
            toolCard.innerHTML = `
                <div class="tool-name">${tool.name.toUpperCase()}</div>
                <div class="tool-status ${statusClass}">${statusText}</div>
                <div style="font-size: 0.8rem; color: #888; margin-top: 5px;">${tool.description}</div>
            `;
            if (tool.installed) {
                toolCard.addEventListener('click', () => {
                    toolSelect.value = tool.id;
                });
            }
            toolsGrid.appendChild(toolCard);
            
            // Add to select
            const option = document.createElement('option');
            option.value = tool.id;
            option.textContent = `${tool.name} - ${tool.description} ${tool.installed ? '' : '(NOT INSTALLED)'}`;
            option.disabled = !tool.installed;
            toolSelect.appendChild(option);
        });
        
        addTerminalLine('[SYSTEM] Tools loaded successfully');
        addTerminalLine(`[SYSTEM] ${tools.length} tools available`);
    } catch (error) {
        addTerminalLine('[ERROR] Failed to load tools', true);
        console.error('Error loading tools:', error);
    }
}

// Terminal Output
function addTerminalLine(text, isError = false) {
    const terminal = document.getElementById('terminalOutput');
    const cursor = terminal.querySelector('.terminal-cursor');
    
    const line = document.createElement('div');
    line.className = 'terminal-line';
    if (isError) {
        line.style.color = '#ff3333';
    }
    line.textContent = `[${new Date().toLocaleTimeString()}] ${text}`;
    
    terminal.insertBefore(line, cursor);
    terminal.scrollTop = terminal.scrollHeight;
}

// Handle Scan Form Submission with Server-Sent Events
document.getElementById('scanForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const formData = new FormData(e.target);
    const data = {
        tool: formData.get('tool'),
        target: formData.get('target'),
        options: formData.get('options') || ''
    };
    
    if (!data.tool || !data.target) {
        addTerminalLine('[ERROR] Please select a tool and enter a target', true);
        return;
    }
    
    addTerminalLine(`[INITIATING] ${data.tool} scan on ${data.target}`);
    addTerminalLine('[STATUS] Connecting to target...');
    
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>SCANNING...</span><div class="glitch-effect"></div>';
    
    try {
        const response = await fetch('/api/scan', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        
        if (!response.ok) {
            const error = await response.json();
            addTerminalLine(`[ERROR] ${error.error}`, true);
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalText;
            return;
        }
        
        // Handle Server-Sent Events stream
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n\n');
            buffer = lines.pop() || '';
            
            for (const line of lines) {
                if (line.startsWith('data: ')) {
                    const content = line.slice(6);
                    
                    if (content === '__DONE__') {
                        addTerminalLine('[COMPLETE] Scan finished successfully');
                        submitBtn.disabled = false;
                        submitBtn.innerHTML = originalText;
                        continue;
                    }
                    
                    if (content.startsWith('__ERROR__:')) {
                        addTerminalLine(content.replace('__ERROR__:', '[ERROR]'), true);
                        submitBtn.disabled = false;
                        submitBtn.innerHTML = originalText;
                        continue;
                    }
                    
                    // Display each line as it comes
                    addTerminalLine(content.trim());
                }
            }
        }
    } catch (error) {
        addTerminalLine(`[ERROR] Request failed: ${error.message}`, true);
        console.error('Scan error:', error);
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalText;
    }
});

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    addTerminalLine('[SYSTEM] DDOS_F16 Platform initialized');
    addTerminalLine('[SYSTEM] Loading modules...');
    loadTools();
    
    // Random glitch effect on title
    setInterval(() => {
        const title = document.querySelector('.glitch-text');
        title.style.textShadow = `${Math.random() * 4 - 2}px ${Math.random() * 4 - 2}px 0 #00ffff, ${Math.random() * 4 - 2}px ${Math.random() * 4 - 2}px 0 #ff00ff`;
        setTimeout(() => {
            title.style.textShadow = '';
        }, 100);
    }, 3000);
});
