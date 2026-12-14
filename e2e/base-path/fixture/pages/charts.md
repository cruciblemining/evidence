---
title: Charts
---

# Charts

```sql by_region
select region, amount from sales order by region
```

<!-- The function makes this a JS-mode chart, which renders in the sandbox iframe. -->
{% custom_echart data="by_region" %}
{
  xAxis: { type: 'category' },
  yAxis: { axisLabel: { formatter: (value) => String(value) } },
  series: [{ type: 'bar', encode: { x: 'region', y: 'amount' } }]
}
{% /custom_echart %}

{% map %}
{% area_layer geojson_url="/regions.geojson" geojson_id="id" data="public.regions" area_id="id" value="sum(value)" /%}
{% /map %}
