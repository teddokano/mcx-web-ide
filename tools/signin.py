#!/usr/bin/env python3
"""The part of signing in to GitHub that GitHub does not let a page do by itself, for development.

GitHub sends the browser back to the page with a code, and gives the token for it only to somebody who
has the app's secret, in an answer that a page may not read. tools/serve.py does that here, for the page
that it serves; the published page would need a small one of the same kind (notes/GITHUB.md). It keeps
nothing, and does not hand on the token for renewing.

    tools/signin.py                       asks for the app's client ID and secret, and keeps them outside
                                          this folder, readable for this user only
"""
import getpass
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

kept = Path.home() / '.config/mcx-web-ide/github-app.json'
GITHUB = 'https://github.com'
BACK = 'signed-in.html'  # the page that GitHub sends the browser back to


def app():
    """The client ID and the secret, or None when there are none yet."""
    try:
        found = json.loads(kept.read_text())
        return found['client_id'], found['client_secret']
    except (OSError, ValueError, KeyError):
        return None


def start(origin):
    """What the page needs for sending somebody to GitHub, or None."""
    found = app()
    if not found:
        return None
    back = f'{origin}/{BACK}'
    return {'authorize': f"{GITHUB}/login/oauth/authorize?{urllib.parse.urlencode({'client_id': found[0], 'redirect_uri': back})}"}


def exchange(origin, code, verifier):
    """The token for a code: { token, seconds } or { error }, and the status to answer with."""
    found = app()
    if not found:
        return 404, {'error': 'no app'}
    if not all(isinstance(v, str) and re.fullmatch(r'[\w.~-]{1,200}', v) for v in (code, verifier)):
        return 400, {'error': 'not a code'}
    asked = urllib.parse.urlencode({'client_id': found[0], 'client_secret': found[1], 'code': code,
                                    'code_verifier': verifier, 'redirect_uri': f'{origin}/{BACK}'}).encode()
    request = urllib.request.Request(f'{GITHUB}/login/oauth/access_token', asked, {'Accept': 'application/json', 'User-Agent': 'web-ide'})
    try:
        with urllib.request.urlopen(request, timeout=20) as answer:
            got = json.load(answer)
    except urllib.error.HTTPError as error:
        return 502, {'error': f'GitHub: {error.code}'}
    except (OSError, ValueError):
        return 502, {'error': 'GitHub cannot be reached'}
    if 'access_token' not in got:
        return 400, {'error': str(got.get('error', 'no token'))}
    return 200, {'token': got['access_token'], 'seconds': got.get('expires_in')}


if __name__ == '__main__':
    client = input('Client ID: ').strip()
    secret = getpass.getpass('Client secret (it is not shown): ').strip()
    if not re.fullmatch(r'[\w.-]{10,60}', client) or not re.fullmatch(r'\w{20,100}', secret):
        raise SystemExit('That does not look like them: nothing has been kept')
    kept.parent.mkdir(parents=True, exist_ok=True)
    with os.fdopen(os.open(kept, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w') as out:
        json.dump({'client_id': client, 'client_secret': secret}, out)
    kept.chmod(0o600)
    print(f'Kept in {kept}')
