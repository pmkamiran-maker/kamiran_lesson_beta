"""Account browser suite. Set KAMIRAN_BROWSER_TRANSPORT=adapter for a local render-only environment."""
from pathlib import Path
import os,runpy
runpy.run_path(str(Path(__file__).with_name('accounts-browser-adapter.py' if os.environ.get('KAMIRAN_BROWSER_TRANSPORT')=='adapter' else 'accounts-browser-native.py')),run_name='__main__')
