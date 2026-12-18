# LipiCheck Lab

**Compare two versions of an assistant reply in English, Kannada or Hindi.** Check whether a prompt change fixed a mistake in one language while introducing another somewhere else.

Imagine a support bot promising a delivery at 6 PM. Its Kannada reply reads naturally, but the new version says ೮ instead of ೬. LipiCheck normalizes regional digits and flags the missing 6. Both versions stay visible so a reviewer can inspect what happened.

![LipiCheck Studio showing a synthetic Kannada delivery time regression](docs/studio.png)

## Try it in a minute

Download the source and open [LipiCheck-Studio.html](LipiCheck-Studio.html) locally in a browser. No setup or sign-in is needed. The file contains the example data and the same rule engine used by the command line.

1. Choose **Regressed**, then **kn-delivery**.
2. Select **Edit case**. Change the candidate reply to **ಸಂಜೆ ೬ ಗಂಟೆಗೆ ವಿತರಣೆ ಮಾಡುತ್ತೇವೆ.**
3. Select **Apply and compare**. The candidate count rises from 30 to 31 out of 36.
4. Select **Save suite** to keep the edits. **Export CSV** saves IDs and outcomes without the prompts and replies.

All included examples are synthetic and intentionally contain mistakes. Scores describe those examples only. This independent tool has no OpenAI affiliation. It does not rank models or validate whether a response is safe or factually true.

## Three ways to use the same checks

| Component | Use it for | Requirements |
| --- | --- | --- |
| Studio | Compare replies side by side, edit rules, add cases and filter regressions | Modern browser |
| Command line and GitHub Action | Review saved responses, compare prompt revisions, require a passing result on a pull request | Node.js 20+ |
| Local MCP server | Let a compatible coding assistant call two read-only checks | Node.js 20+ and an MCP client |

### Run offline from a terminal

Run these inside the repository. No npm packages are required.

```sh
node --test
node src/cli.js check examples/demo.json
node src/cli.js check examples/quick.json --format md
node src/cli.js check examples/passing.json --gate any
```

The demo covers 12 tasks in each of three languages. Its candidate passes 30 cases and the baseline passes 26. Seven improve, three regress and three still fail. This illustrates how a better total can hide individual regressions.

### Compare genuine responses

Copy the same prompt into two versions of your assistant. Paste each answer into the corresponding Studio field. Define the expected properties before reviewing the answers. For a fair comparison, keep the data, prompt and rules fixed when changing the model. Review ambiguous cases with a speaker of the target language.

For larger runs, use the optional [OpenAI Responses and Batch adapters](docs/openai.md). The standalone Studio never calls a model. Live calls are opt-in and can incur API charges. Save private data outside the repository.

### Check a pull request

A **new** gate returns exit code 1 when a passing case starts failing. The **any** gate fails if even one candidate case fails. The default **none** prints results without blocking. Invalid input or a capture error returns 2. Use a reviewed baseline and protect changes to the expected answers.

This repository includes a [composite Action](action.yml) and a [workflow using it](.github/workflows/test.yml). The workflow checks a clean fixture, runs the test suite and rebuilds the offline app. See [integrations](docs/integrations.md) to set up a different repository or a local MCP client.

## Scope

- Checks cover required and excluded phrases, numeric values, exact replies, word limits, writing systems and top-level JSON fields.
- The script check can distinguish Devanagari from Kannada. It cannot distinguish Hindi from Marathi or evaluate a translation.
- A reply can include the required number and a contradictory number. Review the answer or use an exact check where possible.
- No runtime analytics, background server or model-based judge. Handle exported datasets as sensitive files.

[Rule guide](docs/rules.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)

The initial implementation and example data were created with AI assistance. Independent language review and real-world test cases are welcome.
