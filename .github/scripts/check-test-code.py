#!/usr/bin/env python3
import json
import os
import re
import subprocess
import sys
from urllib.parse import unquote

PROJECTS = ('games/', 'www/', 'books/')
CODE = re.compile(r'\.(?:ts|tsx|js|mjs)$')
SPEC_FILE = re.compile(r'(?:^|/)docs/specs/(\d+)-[^/]+\.md$')
REQUIREMENT = re.compile(r'^(?:[-*+]|\d+[.)])\s+`?(\d+-\d+)(?![\w-])')
CONTRAST_FORMULA = re.compile(r'(?<![\w.])(?:0?\.2126|0?\.7152|0?\.0722|0?\.04045|0?\.03928|12\.92)(?!\d)|\+\s*0?\.05\s*\)\s*/')
COMPUTED_STYLE = re.compile(r'\b(?:getComputedStyle|computedStyleMap|toHaveCSS)\s*\(')
LOOK_RULE = re.compile(r'//\s*look rule:\s*(\d+-\d+)(?![\w-])')
COMMENT_LINE = re.compile(r'^\s*//')
FAKE = re.compile(r'^[ \t]*(?:export[ \t]+)?(?:default[ \t]+)?(?:declare[ \t]+)?(?:abstract[ \t]+)?(?:class|function|const|let)[ \t]+(Fake[A-Z]\w*)', re.M)
TOP_LEVEL = re.compile(r'^(?:export|default|declare|abstract|class|function|const|let|var|type|interface|enum)\b')
IMPORT = re.compile(r'''(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}/[^'"]+)['"]''')
ROW = re.compile(r'^\s*\|(.*)\|\s*$')
SEPARATOR = re.compile(r'^[\s|:-]+$')
LINK = re.compile(r'\[(?:[^\[\]]|\[[^\]]*\])*\]\(([^()\s]+)\)')
FAKE_CELL = re.compile(r'^`(Fake[A-Z]\w*)`$')
WITH_THE_FAKE = 'checked by the tests with the fake'
NOT_CHECKED = re.compile(r'^not checked\b\W*(.*)$', re.I)
HUNK = re.compile(r'^@@ -\S+ \+(\d+)(?:,(\d+))? @@')

errors = []


def error(path, line, message):
    errors.append((path, line, message))


def git(*args):
    return subprocess.run(['git', *args], capture_output=True, text=True, check=True).stdout


def commit_exists(ref):
    return bool(ref) and subprocess.run(['git', 'cat-file', '-e', f'{ref}^{{commit}}'], capture_output=True).returncode == 0


def base_commit():
    event = os.environ.get('GITHUB_EVENT_NAME')
    payload = {}
    if os.environ.get('GITHUB_EVENT_PATH'):
        with open(os.environ['GITHUB_EVENT_PATH'], encoding='utf-8') as text:
            payload = json.load(text)
    if event == 'merge_group':
        return payload['merge_group']['base_sha']
    if event == 'push' and commit_exists(payload.get('before')):
        return payload['before']
    if event:
        return 'HEAD^1'
    for main in ('origin/main', 'main'):
        if commit_exists(main):
            return git('merge-base', 'HEAD', main).strip()
    sys.exit('found neither origin/main nor main to compare with')


def repository_files():
    listed = git('ls-files', '-z', '--cached', '--others', '--exclude-standard')
    return {path for path in listed.split('\0') if path and os.path.isfile(path)}


def added_lines(base):
    added = {}
    deleted = {}
    path = None
    for line in git('diff', '-U0', '--no-color', '--no-ext-diff', '--find-renames', '--src-prefix=a/', '--dst-prefix=b/', base, '--').splitlines():
        if line.startswith('+++ '):
            path = None if line == '+++ /dev/null' else line[6:]
            continue
        hunk = HUNK.match(line)
        if hunk and path:
            start, count = int(hunk.group(1)), int(hunk.group(2) or 1)
            added.setdefault(path, set()).update(range(start, start + count))
            if count == 0:
                deleted.setdefault(path, set()).update((start, start + 1))
    for path in git('ls-files', '-z', '--others', '--exclude-standard').split('\0'):
        if path and os.path.isfile(path):
            added[path] = None
    return added, deleted


def in_projects(path):
    return any(path == project.rstrip('/') or path.startswith(project) for project in PROJECTS)


def is_test_file(path):
    return f'/tests/' in f'/{path}' or '.test.' in os.path.basename(path)


def is_test_code(path):
    return in_projects(path) and bool(CODE.search(path)) and is_test_file(path)


def read(path):
    with open(path, encoding='utf-8') as text:
        return text.read()


def innermost(path, folders):
    folder = os.path.dirname(path)
    while folder:
        if folder in folders:
            return folder
        folder = os.path.dirname(folder)
    return None


def requirements_under(root, files, cache={}):
    if root not in cache:
        cache[root] = set()
        for path in files:
            if path.startswith(f'{root}/docs/specs/') and SPEC_FILE.search(path):
                for line in read(path).splitlines():
                    requirement = REQUIREMENT.match(line)
                    if requirement:
                        cache[root].add(requirement.group(1))
    return cache[root]


def check_markers(path, spec_roots, files):
    root = innermost(path, spec_roots)
    for number, line in enumerate(read(path).splitlines(), 1):
        for marker in LOOK_RULE.findall(line):
            if root is None or marker not in requirements_under(root, files):
                error(path, number, f'the look rule {marker} is not a requirement of the specification of the project or module of this file')


def check_look(path, changed):
    lines = read(path).splitlines()
    for number, line in enumerate(lines, 1):
        if changed is not None and number not in changed:
            continue
        if CONTRAST_FORMULA.search(line):
            error(path, number, 'this line computes a contrast or a luminance itself; take it from a maintained library, such as colorjs.io in games/')
        if not COMPUTED_STYLE.search(line):
            continue
        marker = LOOK_RULE.search(line)
        above = number - 2
        while not marker and above >= 0 and COMMENT_LINE.match(lines[above]):
            marker = LOOK_RULE.search(lines[above])
            above -= 1
        if not marker:
            error(path, number, 'this line reads a computed style; check the look with axe-core or a screenshot, or mark the one check of a look rule that a requirement names with a comment "// look rule: <ID>" on this line or right above it')


def resolve_import(source, target, files):
    path = os.path.normpath(os.path.join(os.path.dirname(source), target))
    for candidate in (path, f'{path}.ts', f'{path}.js', f'{path}/index.ts', f'{path}/index.js'):
        if candidate in files:
            return candidate
    return None


def reached(path, imports):
    seen = set()
    stack = [path]
    while stack:
        current = stack.pop()
        if current not in seen:
            seen.add(current)
            stack.extend(imports.get(current, ()))
    return seen


def fakes_of(path):
    source = read(path)
    return [(match.group(1), source.count('\n', 0, match.start()) + 1) for match in FAKE.finditer(source)]


def fake_blocks(path):
    lines = read(path).splitlines()
    starts = [number for number, line in enumerate(lines, 1) if TOP_LEVEL.match(line)] + [len(lines) + 1]
    blocks = {}
    for name, line in fakes_of(path):
        end = next((start for start in starts if start > line), len(lines) + 1)
        blocks[name] = range(line, end)
    return blocks


def documents_on_checks(owner, files):
    prefix = f'{owner}/docs/'
    return sorted(
        path for path in files
        if path.startswith(prefix) and path.endswith('.md') and '/' not in path[len(prefix):]
    )


def link_target(source, target):
    path = unquote(target.partition('#')[0])
    if path.startswith('/'):
        return path.lstrip('/')
    return os.path.normpath(os.path.join(os.path.dirname(source), path))


def check_row(document, number, cells, name, fake_file, imports, files):
    if len(cells) != 3 or not cells[1]:
        error(document, number, f'the row of {name} needs three cells: the fake, a message or call that it imitates, and the tests with its real side')
        return
    real_side = cells[2]
    targets = LINK.findall(real_side)
    if not targets:
        reason = NOT_CHECKED.match(real_side)
        if not real_side.lower().startswith(WITH_THE_FAKE) and not (reason and reason.group(1).strip()):
            error(document, number, f'the third cell of the row of {name} links no test with its real side and says neither "{WITH_THE_FAKE}" nor "not checked" with the reason')
        return
    for target in targets:
        test = link_target(document, target)
        if test not in files or not is_test_file(test):
            error(document, number, f'the link to {target} in the row of {name} leads to no test file')
        elif CODE.search(test) and fake_file in reached(test, imports):
            error(document, number, f'{test} in the row of {name} runs with the fake, not with its real side')


def check_fakes(test_code, changed_test_code, owners, files):
    imports = {
        path: {resolve_import(path, target, files) for target in IMPORT.findall(read(path))} - {None}
        for path in files if is_test_file(path) and CODE.search(path)
    }
    declared = {}
    for path in test_code:
        for name, line in fakes_of(path):
            if not name.endswith('Clock'):
                declared.setdefault((innermost(path, owners), name), (path, line))

    listed = set()
    for owner in sorted(owner for owner in owners if in_projects(owner)):
        for document in documents_on_checks(owner, files):
            for number, line in enumerate(read(document).splitlines(), 1):
                row = ROW.match(line)
                if not row or SEPARATOR.match(line):
                    continue
                cells = [cell.strip() for cell in row.group(1).split('|')]
                fake = FAKE_CELL.match(cells[0])
                if not fake:
                    continue
                name = fake.group(1)
                if (owner, name) not in declared:
                    error(document, number, f'{name} is no fake of the test code of {owner}')
                    continue
                listed.add((owner, name))
                check_row(document, number, cells, name, declared[(owner, name)][0], imports, files)

    required = {}
    for path, changed in changed_test_code.items():
        lines = read(path).splitlines()
        for name, block in fake_blocks(path).items():
            outside = [line for number, line in enumerate(lines, 1) if number not in block]
            if changed is None or changed.intersection(block) or re.search(rf'\b{name}\b', '\n'.join(outside)):
                required.setdefault((innermost(path, owners), name), (path, 'declares'))
        words = set(re.findall(r'\bFake[A-Z]\w*', read(path)))
        for target in reached(path, imports) - {path}:
            for name, _ in fakes_of(target):
                if name in words:
                    required.setdefault((innermost(target, owners), name), (path, 'names'))
    for (owner, name), (cause, how) in sorted(required.items()):
        if (owner, name) in listed or (owner, name) not in declared:
            continue
        path, line = declared[(owner, name)]
        documents = [os.path.basename(document) for document in documents_on_checks(owner, files)]
        suggested = next((each for each in ('verification.md', 'tests.md') if each in documents), 'verification.md')
        error(path, line, f'{name} has no row in the document on checks of {owner}, and the change edits {cause}, which {how} it; add a row for each message or call that it imitates to a document in {owner}/docs/, such as {suggested}')


def main():
    base = base_commit()
    files = repository_files()
    spec_roots = {path[:SPEC_FILE.search(path).start()].rstrip('/') for path in files if SPEC_FILE.search(path)}
    owners = {os.path.dirname(path) for path in files if os.path.basename(path) == 'AGENTS.md'}
    test_code = sorted(path for path in files if is_test_code(path))
    added, deleted = added_lines(base)
    changed_test_code = {path: added[path] for path in test_code if path in added}
    for path in test_code:
        check_markers(path, spec_roots, files)
    for path, changed in changed_test_code.items():
        check_look(path, changed)
    edited_fakes = {
        path: None if changed is None else changed | deleted.get(path, set())
        for path, changed in changed_test_code.items()
    }
    check_fakes(test_code, edited_fakes, owners, files)
    for path, line, message in errors:
        print(f'{path}:{line}: {message}')
    for path, line, message in errors:
        print(f'::error file={path},line={line}::{message}')
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
