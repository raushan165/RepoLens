"""Install missing local dependencies, then supervise the two loopback services."""
import hashlib
import os
from pathlib import Path
import shutil
import socket
import subprocess as sp
import sys
import time
import urllib.request
import webbrowser

root = Path(__file__).resolve().parent
os.chdir(root)
windows = os.name == 'nt'
venv = root / '.venv' / ('Scripts/python.exe' if windows else 'bin/python')
npm = shutil.which('npm.cmd' if windows else 'npm')
children = []


def run_if_changed(lock, flag, command, cwd):
    stamp = Path(flag)
    version = hashlib.sha256(Path(lock).read_bytes()).hexdigest()
    if not stamp.exists() or stamp.read_text() != version:
        sp.run(command, cwd=cwd, check=True)
        stamp.write_text(version)


def start(cwd, args, url, env):
    proc = sp.Popen(args, cwd=cwd, env=env)
    children.append(proc)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(150):
        if proc.poll() is not None:
            raise RuntimeError(f"{cwd} exited. See the earlier error.")
        try:
            with opener.open(url, timeout=1):
                return
        except OSError:
            time.sleep(.2)
    raise RuntimeError(f"{cwd} did not become ready in time.")


def main():
    if sys.version_info < (3, 10):
        raise RuntimeError("Install Python 3.12 and try again.")
    if not npm or not shutil.which('node') or int(sp.check_output(['node', '-p', 'process.versions.node.split(".")[0]'])) < 22:
        raise RuntimeError("Install Node.js 24 with npm, then reopen this launcher.")
    print('Preparing RepoLens. First run downloads dependencies.', flush=True)
    if not venv.exists():
        sp.run([sys.executable, '-m', 'venv', '.venv'], check=True)
    run_if_changed('engine/requirements.txt', '.venv/.installed',
                   [venv, '-m', 'pip', 'install', '-r', 'requirements.txt'], 'engine')
    for name in ['server', 'web']:
        if name == 'web' and Path('web/dist/index.html').exists() and '--build' not in sys.argv:
            continue
        run_if_changed(name+'/package-lock.json', name+'/node_modules/.installed',
                       [npm, 'ci', '--no-audit', '--no-fund'], name)
        if name == 'web':
            sp.run([npm, 'run', 'build'], cwd=name, check=True)
    env = os.environ.copy()
    if Path('.env').exists():
        for line in Path('.env').read_text(encoding='utf-8-sig').splitlines():
            if line.strip() and not line.lstrip().startswith('#') and '=' in line:
                key, value = line.split('=', 1)
                env[key.strip()] = value.strip().strip('"').strip("'")
    port = int(env.get('PORT', 3210))
    for number in (port, 8210):
        with socket.socket() as s:
            try:
                s.bind(('127.0.0.1', number))
            except OSError:
                raise RuntimeError(f'Port {number} is in use. Close the previous instance first.')
    base = 'http://127.0.0.1:'
    env['ANALYSIS_URL'] = base+'8210'
    start('engine', [venv, '-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8210'],
          base+'8210/health', env)
    start('server', ['node', 'index.js'], base+str(port)+'/api/repos', env)
    print('Open '+base+str(port)+'   |   Press Ctrl+C here to stop.', flush=True)
    if '--no-browser' not in sys.argv:
        webbrowser.open(base+str(port))
    while all(p.poll() is None for p in children):
        time.sleep(.5)
    raise RuntimeError('A service stopped unexpectedly.')


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        pass
    except Exception as error:
        sys.exit(f'RepoLens could not start. {error}')
    finally:
        for child in reversed(children):
            if child.poll() is None:
                child.terminate()
                try:
                    child.wait(timeout=4)
                except sp.TimeoutExpired:
                    child.kill()
