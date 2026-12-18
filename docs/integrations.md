# Integrations

## GitHub Actions

Use checkout and setup-node first. Select Node 22 or 24. In a copy of this repo the local step is:

```yaml
- uses: ./
  with:
    suite: examples/passing.json
    gate: any
```

In an external project, use a reviewed commit of the published repository. Replace COMMIT_SHA with the full 40-character hash before running.

```yaml
- uses: jeevankag2006-tech/lipicheck-lab@COMMIT_SHA
  with:
    suite: evaluations/support.json
    gate: new
```

The action compares saved replies. It appends a Markdown table to the step summary and returns the CLI exit code. It needs a shell with Bash and runs without secrets. Generate and review the candidate replies separately. Jobs running untrusted changes should have read-only permissions and no API keys.

## Local MCP tools

This experimental server communicates over standard input and output. It supports initialize, ping, tools/list, and tools/call. Compatible clients launch a new process. It never invokes a shell, reads arbitrary files or calls a model. Data sent by an assistant client still follows that client's policies.

For a Codex CLI installation that supports local MCP servers, run from the project root:

```sh
codex mcp add lipicheck -- node "$PWD/src/mcp.js"
codex mcp list
```

This changes the local client configuration. To remove the entry, run `codex mcp remove lipicheck`. For other compatible clients configure command node and a single argument containing the absolute path to src/mcp.js. The file must remain at that path. No public endpoint or ChatGPT web app installation is included.

Test the local protocol without installing a client:

```sh
node src/mcp.js < examples/mcp.jsonl
```

Three JSON replies are expected. The initialized notification is silent. The last result flags a missing number in a Kannada reply.

| Tool | Input |
| --- | --- |
| check_reply | reply, lang, rules |
| compare_replies | prompt, before, after, lang, rules |

See [the local tools specification](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) and [Codex MCP documentation](https://developers.openai.com/codex/mcp/). Only the small tools subset above is implemented. Tests cover a simulated client and a subprocess exchange.
