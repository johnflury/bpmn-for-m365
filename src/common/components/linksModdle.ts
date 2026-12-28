// Moddle extension that stores links on diagram elements inside <extensionElements>:
//   <bf:links><bf:link title="Policy" href="https://..."/></bf:links>
// Other BPMN/DMN tools ignore the unknown namespace and keep it when saving.
export const LINKS_NAMESPACE: string = 'http://bpmn-for-m365/schema/links/1.0';
export const LINKS_PREFIX: string = 'bf';

export const linksModdleDescriptor: Record<string, unknown> = {
  name: 'BpmnForM365Links',
  uri: LINKS_NAMESPACE,
  prefix: LINKS_PREFIX,
  xml: { tagAlias: 'lowerCase' },
  types: [
    {
      name: 'Links',
      superClass: ['Element'],
      properties: [{ name: 'values', type: 'Link', isMany: true }]
    },
    {
      name: 'Link',
      superClass: ['Element'],
      properties: [
        { name: 'title', type: 'String', isAttr: true },
        { name: 'href', type: 'String', isAttr: true }
      ]
    }
  ]
};
