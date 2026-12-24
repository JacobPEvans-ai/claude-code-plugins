---
name: vendor-docs
description: >-
  Look up product documentation for the exact version in use, such as Cribl Stream 4.17 or Splunk Enterprise 9.4,
  in the self-hosted index. Use before stating how a product, setting, command or API behaves, and whenever an answer
  depends on the version.
license: Apache-2.0
metadata:
  version: "1.0.0"
  author: Dryvist
  hermes: '{"category":"research","related_skills":["github-code-search"],"tags":["documentation","version","cribl","splunk"]}'
---

# Vendor documentation by version

The MCP server registered as `vendor-docs` runs [Grounded Docs](https://github.com/arabold/docs-mcp-server). It holds the
vendors' own documentation, with a separate index for each product version.
Products change between versions, so an answer from memory or from the newest page is often wrong for the version in use.

## Steps

1. **Find the version in use.** Read it from the system, its configuration or the request. If nothing says it, ask, or
   say which version you assume.
2. **Check that it is indexed:** `list_libraries`, or `find_version` for one product.
3. **Search that version:** `search_docs` with `library`, `version` and a few plain words. Always pass `version`: without
   it the search uses the newest one.
4. **Read the page** with `read_page` when the search result is only part of the answer.
5. **Name the version and the page's address** in the answer.

## When it isn't there

- **The version is missing.** Say so. Use the nearest indexed version only if you say which one it is.
- **The product is missing.** Ask for it to be added to the index's product list. That is one entry with a name, the
  versions and a start address.
- **The server is missing or down.** Say that the answer is not checked against the documentation.

Use only the tools named above. Do not use the server's `fetch_url`, and never start a crawler of your own to fill a gap:
new pages come only from the product list.

For open-source libraries and frameworks, `context7` covers more products.
