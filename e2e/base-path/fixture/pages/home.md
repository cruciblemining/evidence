---
title: Home
---

# Base path fixture

Total amount: {% value data="public.sales" value="sum(amount)" /%}

{% dropdown id="region" data="public.sales" value_column="region" title="Region" /%}

## Links

- [Markdown detail](/detail)
- [Relative detail](detail)
- [Section](#section)
- [Query string](?region=QLD)
- [Protocol relative](//cdn.example.com/x.png)
- [External](https://example.com)
- [Already prefixed](/reports/q3)
- [Nested margins](/finance/margins)

{% link_button url="/detail" title="Link button detail" /%}

{% table data="public.sales" link="page" /%}

{% html %}
<a id="html-link" href="/detail">Html link</a>
<button id="html-navigate" type="button">Html navigate</button>
<script>
	document.getElementById("html-navigate").addEventListener("click", () => evidence.navigate("/detail"));
	evidence.ready();
</script>
{% /html %}

## Section
