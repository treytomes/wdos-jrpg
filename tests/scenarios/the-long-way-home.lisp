;;; Keyboard journey after returning Pip's keepsake. Produce instructions only;
;;; the independent host must observe every actual step and dialogue.
(define (long-way-home standalone? seed)
  (define meeting-x (if standalone? (if (= seed 2026) 9 7) 10))
  (define south-route? (and standalone? (= seed 2026)))
  (define reception
    (append '((check-offer))
            (walk-from reception-view (walk-to reception-aisle) (walk-to reception-counter))
            '((wait "Space: touch Orin"))))
  (define meeting
    (append '((down 15 16 14) (left 13 12 16))
            (if standalone? '() '((check-text-clue)))
            (list (list 'left 11 meeting-x 16))
            (if south-route? '((down 17 17 9)) '())
            '((find "Rowan"))))
  (append
    ;; Orin offers the errand. Repeating the conversation must not restart it.
    (walk-from beside-pip (walk-to bedside) (walk-to bedroom-door) (walk-to reception-view))
    reception
    '((talk "Pip asked me to thank Rowan")
      (wait "Quest started: The Long Way Home")
      (talk "Look for Rowan")
      (journal "Thank Rowan on the village trails."))
    (walk-from reception-counter (walk-to lobby-center) (walk-to inn-entrance))
    '((cross #f #t))
    ;; Wait for the actual walker, not just the expected tile.
    meeting
    '((find "Rowan") (talk "Pip thinks I walked her")
      (wait "Journal updated: Return to Orin") (hidden)
      (find "Rowan") (talk "Tell Orin we helped each other.")
      (journal "Tell Orin at the inn how Pip helped."))
    (if south-route? '((up 16 16 9)) '())
    (list (list 'right (+ meeting-x 1) 14 16))
    ;; Delivery and the two completed journal entries.
    '((doorway) (cross #t))
    (walk-from inn-entrance (walk-to lobby-west) (walk-to reception-view))
    reception
    '((talk "So that's why Pip's been drawing")
      (wait "Quest complete: The Long Way Home")
      (journal #f) (talk "Welcome to Mosswater Inn!"))
    (walk-from reception-counter (walk-to reception-aisle) (walk-to reception-view))
    '((settle) (hidden)
      (shown "Quest: The Long Way Home completed."))
    (if standalone?
        (append (walk-from reception-view (walk-to lobby-west) (walk-to inn-entrance))
                '((cross #f)) meeting
                '((talk "I still count the turns")
                  (absent "Quest complete: The Long Way Home")))
        '())))
