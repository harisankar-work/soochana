import { createGroupingHandler, type GroupingEvent, type GroupingRequest } from "./clustering";

const worker = globalThis as unknown as {
  onmessage: (event: MessageEvent<GroupingRequest>) => void;
  postMessage(event: GroupingEvent): void;
};

const handle = createGroupingHandler((event) => worker.postMessage(event));
worker.onmessage = ({ data }) => handle(data);
