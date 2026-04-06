from flask import Flask, render_template, request, jsonify, Response
import subprocess
import threading
import queue
import os
import signal
import shlex

app = Flask(__name__)

# قائمة الأدوات المدعومة
SUPPORTED_TOOLS = {
    'nmap': {'cmd': 'nmap', 'desc': 'Network Scanner'},
    'nikto': {'cmd': 'nikto', 'desc': 'Web Server Scanner'},
    'sqlmap': {'cmd': 'sqlmap', 'desc': 'SQL Injection Tool'},
    'gobuster': {'cmd': 'gobuster', 'desc': 'Directory Brute-forcer'},
    'masscan': {'cmd': 'masscan', 'desc': 'Fast Port Scanner'},
    'ffuf': {'cmd': 'ffuf', 'desc': 'Fuzz Faster U Fool'}
}

def check_tool_installed(cmd):
    """Check if a tool is installed"""
    try:
        result = subprocess.run(['which', cmd], capture_output=True, text=True)
        return result.returncode == 0
    except:
        return False

@app.route('/')
def index():
    tools_status = {}
    for key, value in SUPPORTED_TOOLS.items():
        tools_status[key] = {
            'name': value['cmd'],
            'description': value['desc'],
            'installed': check_tool_installed(value['cmd'])
        }
    return render_template('index.html', tools=tools_status)

@app.route('/api/tools', methods=['GET'])
def get_tools():
    """Returns list of supported tools with status"""
    tools_list = []
    for key, value in SUPPORTED_TOOLS.items():
        installed = check_tool_installed(value['cmd'])
        tools_list.append({
            'id': key,
            'name': value['cmd'],
            'description': value['desc'],
            'installed': installed
        })
    return jsonify(tools_list)

@app.route('/api/scan', methods=['POST'])
def run_scan():
    """Executes a real security scan"""
    data = request.json
    tool = data.get('tool')
    target = data.get('target')
    options = data.get('options', '')
    
    if not tool or not target:
        return jsonify({'error': 'Missing tool or target'}), 400
    
    if tool not in SUPPORTED_TOOLS:
        return jsonify({'error': 'Unsupported tool'}), 400
    
    cmd = SUPPORTED_TOOLS[tool]['cmd']
    
    # Check if tool is installed
    if not check_tool_installed(cmd):
        return jsonify({'error': f'Tool {cmd} is not installed on the server'}), 400
    
    # Build command safely
    cmd_parts = [cmd]
    
    # Add options safely
    if options:
        try:
            opt_list = shlex.split(options)
            cmd_parts.extend(opt_list)
        except Exception as e:
            return jsonify({'error': f'Invalid options format: {str(e)}'}), 400
    
    # Add target (sanitize to prevent command injection)
    # Only allow IP addresses, domain names, and URLs
    import re
    if not re.match(r'^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$|^(\d{1,3}\.){3}\d{1,3}$|^https?://', target):
        return jsonify({'error': 'Invalid target format'}), 400
    
    cmd_parts.append(target)
    
    # Create queue for output
    q = queue.Queue()
    
    def run_command(cmd_list, output_queue):
        try:
            process = subprocess.Popen(
                cmd_list,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                preexec_fn=os.setsid
            )
            
            for line in iter(process.stdout.readline, ''):
                if line:
                    output_queue.put(line)
            
            process.wait()
            if process.returncode == 0:
                output_queue.put("__DONE__")
            else:
                output_queue.put(f"__ERROR__: Process exited with code {process.returncode}")
        except Exception as e:
            output_queue.put(f"__ERROR__: {str(e)}")
    
    # Start thread
    thread = threading.Thread(target=run_command, args=(cmd_parts, q))
    thread.start()
    
    def generate():
        while True:
            try:
                line = q.get(timeout=5)
                if line == "__DONE__":
                    yield "data: __DONE__\n\n"
                    break
                elif line.startswith("__ERROR__"):
                    yield f"data: {line}\n\n"
                    break
                else:
                    yield f"data: {line}\n\n"
            except queue.Empty:
                if not thread.is_alive():
                    yield "data: __DONE__\n\n"
                    break
                continue
        thread.join()
    
    return Response(generate(), mimetype='text/event-stream')

if __name__ == '__main__':
    print("🚀 DDOS_F16 Platform Starting...")
    print("📡 Listening on http://0.0.0.0:5001")
    app.run(debug=False, host='0.0.0.0', port=5001, threaded=True)
