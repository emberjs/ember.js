import Component from '@glimmer/component';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@ember/component';

// SVG in a template, and SVG rendered into an SVG element of the page
// (`#legend`, loose.html): the `<rect>` of the `{{#in-element}}` block has no
// `<svg>` around it in the template, it is an SVG element because its
// destination is one.
class Chart extends Component {
  legend = document.getElementById('legend');
}

export default setComponentTemplate(
  precompileTemplate(
    `<svg data-test-chart width="10" height="10"><circle cx="5" cy="5" r="4" /></svg>
    {{#in-element this.legend}}<rect data-test-legend width="4" height="4" />{{/in-element}}`
  ),
  Chart
);
