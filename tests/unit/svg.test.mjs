import assert from 'node:assert/strict'
import test from 'node:test'
import { svgoOptimizer } from 'astro/config'

// The site keeps SVG optimization off. Exercise the scoped SVGO overrides independently.
test('Astro SVG selectors apply styles only to matching elements', async () => {
  const input = `<svg xmlns="http://www.w3.org/2000/svg">
    <style>
      g > rect.mark[data-kind="primary"] { fill: red }
      rect + circle:nth-child(2) { stroke: blue }
    </style>
    <g><rect class="mark" data-kind="primary"/><circle/><rect class="mark"/></g>
  </svg>`
  const optimizer = svgoOptimizer({ plugins: ['inlineStyles'] })
  const svg = await optimizer.optimize(input, 'local.svg')
  assert.doesNotMatch(svg, /<style/)
  assert.match(svg, /<rect\b[^>]*style="fill:red"[^>]*\/>/)
  assert.match(svg, /<circle\b[^>]*style="stroke:blue"[^>]*\/>/)
  assert.equal(svg.match(/style="/g)?.length, 2)
  assert.equal(svg.match(/<rect\b/g)?.length, 2)
})
