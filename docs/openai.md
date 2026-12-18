# OpenAI integrations

The following options are independent. No API credentials are needed for the browser, MCP server, comparison command or file conversion.

## Option A • Live Responses API

Read all three prompts in examples/quick.json and the instructions first. Choose a text model available to your API project that accepts the parameters below. Supply OPENAI_API_KEY through a local secret manager in your shell. Avoid credentials in scripts, chat or version control. Set MODEL to the exact model identifier you intend to use.

```sh
mkdir -p private
node src/cli.js capture examples/quick.json "$MODEL" examples/instructions.txt private/new.json --confirm-calls 3
node src/cli.js check private/new.json --format md
```

This sends one paid API request per case to https://api.openai.com/v1/responses. The capture sends model, instructions, each prompt, store=false and max_output_tokens=512. It leaves old replies and rules out of the request. It replaces the candidate replies in a new file. Existing output files are protected.

The count must match exactly, with a limit of 50 per live batch. The count limits requests, not cost. The 90-second timeout and refusal checks stop on the first error. Earlier requests may still be billed. There is no automatic retry. Incomplete runs discard the partial output. Use small batches first. Review API data controls before sending any prompts. The store flag does not promise zero retention.

## Option B • Batch files

Create a JSONL file locally. This step makes no API call.

```sh
mkdir -p private
node src/batch.js pack examples/quick.json "$MODEL" examples/instructions.txt private/input.jsonl
```

Use the [Batch guide](https://developers.openai.com/api/docs/guides/batch) to submit it separately for /v1/responses if desired. Charges can apply. Download both versions of the output to the paths below. For meaningful comparisons use the same suite and distinct models or instructions. Never change an ID between exporting requests and collecting results.

```sh
node src/batch.js collect examples/quick.json before private/output-a.jsonl private/base.json
node src/batch.js collect private/base.json after private/output-b.jsonl private/pair.json
node src/cli.js check private/pair.json --gate new
```

Open Studio and import private/pair.json. The reader matches custom_id to case IDs regardless of output order. It rejects duplicates, missing IDs, unknown IDs, unsuccessful requests, refusals and incomplete text responses. Only assistant output_text is captured. Tool calls and images are outside the current scope. Input JSONL is limited to 32 MiB.

See the [Responses guide](https://developers.openai.com/api/docs/guides/text), [API pricing](https://openai.com/api/pricing/) and [data controls](https://developers.openai.com/api/docs/guides/your-data). The automated API tests use simulated responses.
