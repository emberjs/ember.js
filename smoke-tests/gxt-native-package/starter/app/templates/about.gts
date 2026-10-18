import type { TOC } from '@ember/component/template-only';
import type AboutRoute from '../routes/about.ts';

interface AboutSignature {
  Args: { model: ReturnType<AboutRoute['model']> };
}

<template>
  <p data-test-about>Clicks so far: {{@model.clicks}}</p>
</template> satisfies TOC<AboutSignature>;
