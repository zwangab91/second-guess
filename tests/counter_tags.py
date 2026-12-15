"""Prints build.py's counter tags for one ANALYTICS value, without running the build."""
import ast, pathlib, re, sys
src = (pathlib.Path(__file__).resolve().parent.parent / 'build.py').read_text()
fn = next(n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == 'analytics_tags')
ns = {'re': re, 'sys': sys, 'json': __import__('json')}
exec(compile(ast.Module(body=[fn], type_ignores=[]), 'build.py', 'exec'), ns)
sys.stdout.write(ns['analytics_tags'](sys.argv[1], 'second-guess.onrender.com'))
