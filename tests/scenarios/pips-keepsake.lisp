;;; Each named leg expands into ordinary keyboard steps before play begins.
(define (pips-keepsake)
  (define to-pip
    (walk-from inn-entrance
      (walk-to main-hall)
      (walk-to bedroom-hall)
      (walk-to bedroom-door)
      (walk-to bedside)
      (walk-to beside-pip)))
  (append
    to-pip
    '((talk "I lost my wooden keepsake"))
    (walk-from beside-pip
      (walk-to bedside)
      (walk-to bedroom-door)
      (walk-to bedroom-hall)
      (walk-to main-hall)
      (walk-to inn-entrance))
    '((leave-searching))
    (walk-from inn-steps
      (walk-to trail-junction)
      (walk-to pond-turn)
      (walk-to pond-bank))
    '((pickup "Space: pick up" "Inventory: Wooden keepsake"))
    (walk-from pond-bank (walk-to pond-turn) (walk-to trail-junction))
    ;; The host verifies the ordinary or obstructed approach to the same door.
    '((doorway) (enter-inn))
    to-pip
    '((talk "You found it!"))))
