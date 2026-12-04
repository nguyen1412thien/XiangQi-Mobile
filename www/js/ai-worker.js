// The engine scripts also run in the browser and expose their APIs on window.
self.window = self;
importScripts('xiangqi.js?v=20261202', 'ai.js?v=20261205-coach');

self.onmessage = ({ data: { method, args } }) => {
  if (method === 'localAnswer') {
    importScripts('coach.js?v=20261205-coach');
    self.postMessage(self.XiangqiCoach.localAnswer(...args));
    return;
  }
  const task = self.XiangqiAI[method];
  self.postMessage(task(...args));
};
