
(load "jrpg.lisp")
(define %jrpg-fixture-load-world %jrpg-load-world!)
(define (%jrpg-load-world!)
  (%jrpg-fixture-load-world)
  (set! jrpg-scene-spawn '(14 14)))
(jrpg-run!)
