#!/usr/bin/env python3
"""Capture new screenshots and geometry; never accept cached v64 pictures."""
import runpy
from pathlib import Path
runpy.run_path(str(Path(__file__).with_name('responsive-audit.py')),run_name='__main__')
