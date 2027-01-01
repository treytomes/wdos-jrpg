;;; Dedicated silent bundle entry. A normal launch never requests more slots.
(when (and (equal? (command-line) '("/app/play-v5.lisp" "--mosswater-v5"))
           (hash-table? *env*))
  (hash-table-set! *env* 'jrpg-expanded-bitmaps? #t))
(run-file "/app/jrpg.lisp")
