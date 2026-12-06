import { componentSuite, JitRenderDelegate } from '@glimmer-workspace/integration-tests';

import { ComponentInvocationTests } from './lib/suites/component-invocation';
import { HasBlockSuite } from './lib/suites/has-block';
import { HasBlockParamsHelperSuite } from './lib/suites/has-block-params';
import { ScopeSuite } from './lib/suites/scope';
import { WithDynamicVarsSuite } from './lib/suites/with-dynamic-vars';
import { YieldSuite } from './lib/suites/yield';

/**
 * Curly and `{{component}}` invocation exist only in loose mode.
 */
componentSuite(ComponentInvocationTests, JitRenderDelegate, { kinds: ['curly', 'dynamic'] });
componentSuite(HasBlockSuite, JitRenderDelegate, { kinds: ['curly', 'dynamic'] });
componentSuite(HasBlockParamsHelperSuite, JitRenderDelegate, { kinds: ['curly', 'dynamic'] });
componentSuite(ScopeSuite, JitRenderDelegate, { kinds: ['curly', 'dynamic'] });
componentSuite(WithDynamicVarsSuite, JitRenderDelegate, { kinds: ['curly', 'dynamic'] });
componentSuite(YieldSuite, JitRenderDelegate, { kinds: ['curly', 'dynamic'] });
