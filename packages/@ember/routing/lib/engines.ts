export interface EngineInfo {
  name: string;
  instanceId: number;
  mountPoint: string;
  fullName: string;
  // The engine whose route map mounts this one, if any.
  parent?: EngineInfo;
}

export interface EngineRouteInfo extends EngineInfo {
  localFullName: string;
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  serializeMethod?: (model: {}, params: string[]) => { [key: string]: unknown | undefined };
}
