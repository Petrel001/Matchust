"""Prepare a source checkout and run the local, single-process application."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys

SRC = Path(__file__).resolve().parent
BACK = SRC / 'backend'
FRONT = SRC / 'frontend'
ENV = BACK / '.venv'
PYTHON = ENV / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')


def fingerprint(files):
    digest = hashlib.sha256()
    for path in sorted(files):
        if path.is_file():
            digest.update(path.relative_to(SRC).as_posix().encode())
            digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def changed(stamp, value):
    return not stamp.exists() or stamp.read_text() != value


def prepare():
    if sys.version_info < (3, 11):
        sys.exit('Please install Python 3.11 or later.')
    if not PYTHON.exists():
        subprocess.run([sys.executable, '-m', 'venv', ENV], check=True)
    stamp = ENV / 'matchust-requirements'
    requirements = fingerprint([BACK / 'requirements.txt'])
    if changed(stamp, requirements):
        print('Installing Python dependencies...', flush=True)
        subprocess.run([PYTHON, '-m', 'pip', 'install', '--disable-pip-version-check',
                        '-r', 'requirements.txt'], cwd=BACK, check=True)
        stamp.write_text(requirements)

    sources = [p for folder in ('src', 'public') for p in (FRONT / folder).rglob('*')]
    sources.extend(p for p in FRONT.iterdir() if p.suffix in ('.json', '.ts', '.html'))
    stamp = FRONT / 'dist' / '.matchust-build'
    version = fingerprint(sources)
    if changed(stamp, version) or not (FRONT / 'dist/index.html').is_file():
        npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
        if not npm:
            sys.exit('Please install Node.js 22.12+ with npm and restart.')
        subprocess.run([npm, 'ci', '--no-audit', '--no-fund'], cwd=FRONT, check=True)
        subprocess.run([npm, 'run', 'build'], cwd=FRONT, check=True)
        stamp.write_text(version)


if __name__ == '__main__':
    try:
        prepare()
        sys.exit(subprocess.call([PYTHON, 'serve.py', '--open'], cwd=BACK))
    except KeyboardInterrupt:
        pass
    except subprocess.CalledProcessError as exc:
        sys.exit(f'Setup failed ({exc.returncode}). Check the output above and retry.')
