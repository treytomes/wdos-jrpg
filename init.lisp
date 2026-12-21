;;; Lightweight home initialization: no game assets, graphics or input ownership.
;;; wdos automatically loads /home/init.lisp at interactive boot. Keep it fast.
(define (jrpg)
  "Launch the game explicitly in a graphics-capable wdos host."
  (run-file "~/jrpg.lisp"))

;;; Preserve (run-file "~") as the directory-entry launcher, without launching
;;; or loading the game during ordinary home initialization.
(when (main-module?) (jrpg))
