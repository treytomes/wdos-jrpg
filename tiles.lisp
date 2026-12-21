;;; Compact render indices. Source/Tiled IDs continue to own collision.
;;; Only the deliberately symmetric wall shapes share identical orientations.
(define (%jrpg-wall-mask tile flags)
  (let ((directions (case tile
          ((20) '((1 0) (-1 0)))
          ((30) '((0 -1) (1 0) (-1 0)))
          ((31) '((0 -1) (1 0) (0 1) (-1 0)))
          ((32) '((0 -1) (1 0)))
          (else '()))))
    (apply + (map (lambda (point)
      ;; Forward Tiled transform: diagonal first, then horizontal/vertical.
      (let* ((x (if (odd? flags) (cadr point) (car point)))
             (y (if (odd? flags) (car point) (cadr point)))
             (u (if (>= flags 4) (- x) x))
             (v (if (odd? (quotient flags 2)) (- y) y)))
        (cond ((< v 0) 1) ((> u 0) 2) ((> v 0) 4) (else 8)))) directions))))
(define (%jrpg-tile-canonical-flags tile flags)
  ;; First equivalent orientation of each symmetric shape. Tests independently
  ;; check their N/E/S/W masks and every rendered edge. No load-time enumeration
  ;; to replay on every native file read in the reference evaluator.
  (case tile
    ((20) (if (odd? flags) 1 0))
    ((30) (vector-ref '#(0 1 2 1 0 5 2 5) flags))
    ((31) 0)
    ((32) (vector-ref '#(0 1 2 3 3 2 1 0) flags))
    (else flags)))
(define %jrpg-atlas-base-count 243)
(define %jrpg-atlas-rows 32)
(define (%jrpg-tile-index tile flags phase)
  (if (and (= tile jrpg-scene-water) (= phase 1))
      (+ %jrpg-atlas-base-count flags)
      (let ((canonical (%jrpg-tile-canonical-flags tile flags)))
        ;; Each orientation group omits earlier wall aliases. All base IDs
        ;; remain unchanged; all non-wall tiles still have eight distinct copies.
        (- (+ (vector-ref '#(0 33 65 96 126 155 185 214) canonical) tile)
           (if (and (> tile 20) (>= canonical 2)) 1 0)
           (if (and (> tile 30) (memv canonical '(3 4 6 7))) 1 0)
           (if (and (> tile 31) (> canonical 0)) 1 0)))))
