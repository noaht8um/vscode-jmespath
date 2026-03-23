# JMESPath Formatter (VS Code)

This extension adds a deterministic formatter for JMESPath expressions in VS Code.

## Features

- Registers a `jmespath` language with default `.jmespath` file association.
- Adds a document formatter for JMESPath.
- Adds command `JMESPath: Format Document` (`jmespathFormatter.formatDocument`).
- Supports core JMESPath syntax plus parser-supported community extensions.
- Supports Liongard "RoarPath" compatibility mode (including `~` root and legacy backtick literal parsing). See [Liongard RoarPath commands documentation](https://docs.liongard.com/docs/roarpath-commands).

## Settings

- `jmespathFormatter.maxLineLength` (number, default: `100`)
- `jmespathFormatter.dialect` (`auto` | `standard` | `roarpath`, default: `auto`)

## Quality Gates

```bash
npm run verify
```

This runs compile + tests and is the minimum gate before every commit/PR.

## Development

```bash
npm install
npm run verify
```

Build a local VSIX:

```bash
npm run package:vsix
```

The VSIX is written to `dist/vscode-jmespath-formatter.vsix`.

## Documentation

- [Contributing guide](./CONTRIBUTING.md)
- [Architecture notes](./docs/ARCHITECTURE.md)
- [AI/Codex workflow](./docs/AI_WORKFLOW.md)
- [Changelog](./CHANGELOG.md)
