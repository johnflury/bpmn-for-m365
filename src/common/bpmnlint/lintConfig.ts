// Rules of the bpmnlint "recommended" configuration, bundled statically (no .bpmnlintrc / loader needed).
import adHocSubProcess from 'bpmnlint/rules/ad-hoc-sub-process';
import conditionalFlows from 'bpmnlint/rules/conditional-flows';
import endEventRequired from 'bpmnlint/rules/end-event-required';
import eventBasedGateway from 'bpmnlint/rules/event-based-gateway';
import eventSubProcessTypedStartEvent from 'bpmnlint/rules/event-sub-process-typed-start-event';
import fakeJoin from 'bpmnlint/rules/fake-join';
import global from 'bpmnlint/rules/global';
import labelRequired from 'bpmnlint/rules/label-required';
import linkEvent from 'bpmnlint/rules/link-event';
import noBpmndi from 'bpmnlint/rules/no-bpmndi';
import noComplexGateway from 'bpmnlint/rules/no-complex-gateway';
import noDisconnected from 'bpmnlint/rules/no-disconnected';
import noDuplicateSequenceFlows from 'bpmnlint/rules/no-duplicate-sequence-flows';
import noGatewayJoinFork from 'bpmnlint/rules/no-gateway-join-fork';
import noImplicitSplit from 'bpmnlint/rules/no-implicit-split';
import noImplicitEnd from 'bpmnlint/rules/no-implicit-end';
import noImplicitStart from 'bpmnlint/rules/no-implicit-start';
import noInclusiveGateway from 'bpmnlint/rules/no-inclusive-gateway';
import noMultiInstanceTermination from 'bpmnlint/rules/no-multi-instance-termination';
import noOverlappingElements from 'bpmnlint/rules/no-overlapping-elements';
import singleBlankStartEvent from 'bpmnlint/rules/single-blank-start-event';
import singleEventDefinition from 'bpmnlint/rules/single-event-definition';
import startEventRequired from 'bpmnlint/rules/start-event-required';
import subProcessBlankStartEvent from 'bpmnlint/rules/sub-process-blank-start-event';
import superfluousGateway from 'bpmnlint/rules/superfluous-gateway';
import superfluousLabel from 'bpmnlint/rules/superfluous-label';
import superfluousTermination from 'bpmnlint/rules/superfluous-termination';

const rules: Record<string, unknown> = {
  'rule:bpmnlint/ad-hoc-sub-process': adHocSubProcess,
  'rule:bpmnlint/conditional-flows': conditionalFlows,
  'rule:bpmnlint/end-event-required': endEventRequired,
  'rule:bpmnlint/event-based-gateway': eventBasedGateway,
  'rule:bpmnlint/event-sub-process-typed-start-event': eventSubProcessTypedStartEvent,
  'rule:bpmnlint/fake-join': fakeJoin,
  'rule:bpmnlint/global': global,
  'rule:bpmnlint/label-required': labelRequired,
  'rule:bpmnlint/link-event': linkEvent,
  'rule:bpmnlint/no-bpmndi': noBpmndi,
  'rule:bpmnlint/no-complex-gateway': noComplexGateway,
  'rule:bpmnlint/no-disconnected': noDisconnected,
  'rule:bpmnlint/no-duplicate-sequence-flows': noDuplicateSequenceFlows,
  'rule:bpmnlint/no-gateway-join-fork': noGatewayJoinFork,
  'rule:bpmnlint/no-implicit-split': noImplicitSplit,
  'rule:bpmnlint/no-implicit-end': noImplicitEnd,
  'rule:bpmnlint/no-implicit-start': noImplicitStart,
  'rule:bpmnlint/no-inclusive-gateway': noInclusiveGateway,
  'rule:bpmnlint/no-multi-instance-termination': noMultiInstanceTermination,
  'rule:bpmnlint/no-overlapping-elements': noOverlappingElements,
  'rule:bpmnlint/single-blank-start-event': singleBlankStartEvent,
  'rule:bpmnlint/single-event-definition': singleEventDefinition,
  'rule:bpmnlint/start-event-required': startEventRequired,
  'rule:bpmnlint/sub-process-blank-start-event': subProcessBlankStartEvent,
  'rule:bpmnlint/superfluous-gateway': superfluousGateway,
  'rule:bpmnlint/superfluous-label': superfluousLabel,
  'rule:bpmnlint/superfluous-termination': superfluousTermination
};

const staticResolver = {
  resolveRule: (pkg: string, ruleName: string): unknown => {
    const rule: unknown = rules[`rule:${pkg}/${ruleName}`];
    if (!rule) {
      throw new Error(`unknown rule <${pkg}/${ruleName}>`);
    }
    return rule;
  },
  resolveConfig: (pkg: string, configName: string): unknown => {
    throw new Error(`unknown config <${pkg}/${configName}>`);
  }
};

export const bpmnlintConfig: { config: { rules: Record<string, string> }; resolver: typeof staticResolver } = {
  config: {
    rules: {
      'bpmnlint/ad-hoc-sub-process': 'error',
      'bpmnlint/conditional-flows': 'error',
      'bpmnlint/end-event-required': 'error',
      'bpmnlint/event-based-gateway': 'error',
      'bpmnlint/event-sub-process-typed-start-event': 'error',
      'bpmnlint/fake-join': 'warn',
      'bpmnlint/global': 'warn',
      'bpmnlint/label-required': 'error',
      'bpmnlint/link-event': 'error',
      'bpmnlint/no-bpmndi': 'error',
      'bpmnlint/no-complex-gateway': 'error',
      'bpmnlint/no-disconnected': 'error',
      'bpmnlint/no-duplicate-sequence-flows': 'error',
      'bpmnlint/no-gateway-join-fork': 'error',
      'bpmnlint/no-implicit-split': 'error',
      'bpmnlint/no-implicit-end': 'error',
      'bpmnlint/no-implicit-start': 'error',
      'bpmnlint/no-inclusive-gateway': 'warn',
      'bpmnlint/no-multi-instance-termination': 'warn',
      'bpmnlint/no-overlapping-elements': 'warn',
      'bpmnlint/single-blank-start-event': 'error',
      'bpmnlint/single-event-definition': 'error',
      'bpmnlint/start-event-required': 'error',
      'bpmnlint/sub-process-blank-start-event': 'error',
      'bpmnlint/superfluous-gateway': 'warn',
      'bpmnlint/superfluous-label': 'warn',
      'bpmnlint/superfluous-termination': 'warn'
    }
  },
  resolver: staticResolver
};
