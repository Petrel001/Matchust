"""Serve the built web app and API on a single port."""
import argparse
import os
from pathlib import Path
import subprocess
import sys
import webbrowser

import uvicorn
from dotenv import load_dotenv
from fastapi.staticfiles import StaticFiles

HERE = Path(__file__).resolve().parent
DIST = HERE.parent / 'frontend' / 'dist'


class LocalServer(uvicorn.Server):
    async def startup(self, sockets=None):
        await super().startup(sockets=sockets)
        if self.started and not os.getenv('MATCHUST_NO_BROWSER'):
            webbrowser.open(f'http://127.0.0.1:{self.config.port}/')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--open', action='store_true')
    parser.add_argument('--host', default='127.0.0.1')
    args = parser.parse_args()
    load_dotenv(HERE / '.env')
    os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
    if os.getenv('MATCHUST_SEMANTIC') != '0':
        try:
            subprocess.run([sys.executable, str(HERE / 'install_models.py')], check=True)
        except subprocess.CalledProcessError:
            print('BGE unavailable. Starting with structured matching.', flush=True)
            os.environ['MATCHUST_SEMANTIC'] = '0'

    from app.main import app
    from app import db
    if data := os.getenv('MATCHUST_DATA_DIR'):
        db.DB_PATH = Path(data) / 'matchust.db'
    app.mount('/', StaticFiles(directory=DIST, html=True), name='web')
    port = int(os.getenv('MATCHUST_PORT', '8787'))
    server = LocalServer if args.open else uvicorn.Server
    server(uvicorn.Config(app, host=args.host, port=port)).run()


if __name__ == '__main__':
    main()
