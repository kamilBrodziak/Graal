// A worker that only keeps time: Chrome slows down the timers of a tab you aren't looking at to one a minute.
setInterval(() => postMessage(0), 1000);
