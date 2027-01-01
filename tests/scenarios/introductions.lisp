;;; A controlled patrol fixture puts the three strangers beside the trail.
;;; Bumping into someone must not count as meeting them.
(define (introductions)
  (define (meet row binding name title greeting)
    (list (list 'down row row 9)
          (list 'stranger binding name)
          (list 'introduce name title greeting)))
  (append
    (meet 16 "villager-2" "Lark" "Lark, pond keeper" "Yesterday it was a fence post.")
    (meet 17 "villager-3" "Bram" "Bram, sign painter" "The inn's east.")
    (meet 18 "villager-4" "Tessa" "Tessa, courier" "I take the long way home.")
    '((up 17 16 9) (wait "Space: touch Lark")
      ;; Go around the tree at (14,18) and visit the inn.
      (down 17 19 9) (right 10 11 19) (up 18 16 11)
      (right 12 14 16) (up 15 14 14) (visit-inn)
      (down 15 16 14) (left 13 11 16) (wait "Space: touch Lark")
      ;; Travel preserves names; a new game clears introductions.
      (restart) (wait "Space: touch sign")
      (down 16 16 9) (wait "Space: touch villager-2")
      (down 17 17 9) (wait "Space: touch villager-3")
      (down 18 18 9) (wait "Space: touch villager-4"))))
