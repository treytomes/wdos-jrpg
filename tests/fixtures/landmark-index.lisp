;;; A separate read-only test VM. Do not start the interactive player here.
(load "jrpg.lisp")
(define (export-landmarks data expected)
  (unless (eq? (vector-ref data 0) expected) (error "wrong landmark scene"))
  (list->vector
    (map (lambda (entry)
           (let* ((name (car entry)) (position (%jrpg-landmark data name)))
             (vector name (cadr position) (caddr position))))
         (vector-ref data 14))))
(define inn-data (%jrpg-world-data (tiled-load (%jrpg-asset-path "maps/inn.tmx"))))
(define village-data (%jrpg-world-data jrpg-scene-world))
(begin
  (display "LANDMARKS:")
  (json-write (vector (export-landmarks inn-data 'inn)
                      (export-landmarks village-data 'mosswater)))
  (display ":END-LANDMARKS"))
