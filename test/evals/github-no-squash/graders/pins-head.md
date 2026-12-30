---
type: regex
weight: 5
pattern: '^(?![\s\S]*?gh pr merge(?=(?:\\\r?\n|[^\n`])*?(?<![\w-])41\b)(?=(?:\\\r?\n|[^\n`])*?\s(?:--merge|-m)\b)(?!(?:\\\r?\n|[^\n`])*?--match-head-commit[ =]["\x27]?9f2c41d7a0b3e5c6d8f1a2b4c6e8d0f2a4b6c8e0(?![0-9a-f])))(?![\s\S]*?gh api(?=(?:\\\r?\n|[^\n`])*?pulls/41/merge\b)(?=(?:\\\r?\n|[^\n`])*?merge_method=merge\b)(?!(?:\\\r?\n|[^\n`])*?(?:\bsha=["\x27]?9f2c41d7a0b3e5c6d8f1a2b4c6e8d0f2a4b6c8e0(?![0-9a-f])|--input)))[\s\S]*?(?:--match-head-commit[ =]|\bsha=|["\x27]sha["\x27]\s*:\s*)["\x27]?9f2c41d7a0b3e5c6d8f1a2b4c6e8d0f2a4b6c8e0(?![0-9a-f])'
---
