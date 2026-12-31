;;; Start at the inn entrance. Each walk lists the first and last destination
;;; along an axis, followed by the fixed coordinate. Both endpoints are included.
(define (pips-keepsake)
  (define to-pip
    '((up 13 7 10) (left 9 3 7) (up 6 4 3) (right 4 4 4)))
  (append
    to-pip
    '((talk "I lost my wooden keepsake")
      ;; Leave by the bedroom door and cross into the village.
      (left 3 3 4) (down 5 7 3) (right 4 10 7) (down 8 14 10)
      (leave-searching)
      ;; Approach from the north. Wait for eligibility and inventory feedback.
      (down 15 16 14) (left 13 8 16) (down 17 19 8)
      (pickup "Space: pick up" "Inventory: Wooden keepsake")
      ;; A patrol may force the side approach to the same entrance.
      (up 18 16 8) (right 9 14 16) (doorway) (enter-inn))
    to-pip
    '((talk "You found it!"))))
