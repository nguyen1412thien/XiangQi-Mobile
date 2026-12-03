// The engine scripts also run in the browser and expose their APIs on window.
self.window = self;
importScripts('xiangqi.js?v=20261202', 'ai.js?v=20261203');

self.onmessage = ({ data: { method, args } }) => {
  self.postMessage(self.XiangqiAI[method](...args));
};
