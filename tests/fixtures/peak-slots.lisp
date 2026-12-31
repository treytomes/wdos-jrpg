;;; Optional host compiler experiment. Independent JS measurements remain authoritative.
(define (peak-slots previous live retained reserved)
  (let ((total (+ live retained reserved)))
    (if (> total previous) total previous)))
