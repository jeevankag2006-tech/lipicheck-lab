# Test suite format

Save UTF-8 JSON with a title, version 1 and between 1 and 500 cases. Each ID is unique, starts with a letter or digit, and uses ASCII letters, digits, hyphens or underscores. The maximum ID length is 64. Prompts have a limit of 4,000 JavaScript string units. Each reply has a limit of 12,000. Keep files under 5 MB and leave room for formatting.

```json
{
  "version": 1,
  "title": "Delivery time",
  "cases": [
    {
      "id": "kn-delivery",
      "lang": "kn",
      "prompt": "ಸಂಜೆ 6 ಗಂಟೆಗೆ ವಿತರಣೆ ಎಂದು ಕನ್ನಡದಲ್ಲಿ ತಿಳಿಸಿ.",
      "before": "ಸಂಜೆ ೬ ಗಂಟೆಗೆ ವಿತರಣೆ ಮಾಡುತ್ತೇವೆ.",
      "after": "ಸಂಜೆ ೮ ಗಂಟೆಗೆ ವಿತರಣೆ ಮಾಡುತ್ತೇವೆ.",
      "rules": {"script": 0.8, "numbers": ["6"], "maxWords": 12}
    }
  ]
}
```

## Choose rules

Every reply must contain text and pass all specified checks. Use at least one rule. List rules accept 1 to 20 non-empty strings up to 250 characters each.

| Rule | Value | Behavior |
| --- | --- | --- |
| contains | ["thanks"] | Every substring appears after NFC normalization, lowercase conversion and collapsing spaces. |
| excludes | ["tomorrow"] | Each substring is absent after the same normalization. |
| script | 0.8 | At least 80% of Unicode letters match the assigned script. en uses Latin, kn Kannada and hi Devanagari. No letters means failure. |
| numbers | ["6","250"] | Each item matches a separate numeric token. Western, Kannada and Devanagari digits count. Signs and decimal spelling matter. |
| maxWords | 12 | At most 12 whitespace-separated tokens. |
| exact | "READY" | Literal, case-sensitive equality after trimming both ends. |
| jsonKeys | ["sku","stock"] | Parse the entire answer as a JSON object and check for own, top-level keys. |

Numbers do not handle grouped thousands, dates, fractions or scientific notation. JSON keys do not check value types. Phrase matching is literal and has no word boundaries. A maximum length is useful only alongside a content check. The same rules apply to both versions.

| Baseline | Candidate | Label |
| --- | --- | --- |
| Pass | Pass | Stable |
| Pass | Fail | Regressed |
| Fail | Pass | Improved |
| Fail | Fail | Still failing |

The overall pass percentage gives every case equal weight. The per-language bars divide by that language's case count. The CSV includes rule names for failed checks. JSON reports from the CLI contain rule details, which can include expected answers. A **suite** is the editable input file. A CLI JSON **report** is an analysis and cannot be imported as a suite.
