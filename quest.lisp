;;; Run data only: no display, input, file or framework dependencies.
(define (%jrpg-quest-apply state command)
  (case command
    ((reset) 'not-started)
    ((start) (if (eq? state 'not-started) 'searching state))
    ((pickup) (if (eq? state 'searching) 'carrying state))
    ((return) (if (eq? state 'carrying) 'completed state))
    (else state)))
(define (%jrpg-quest-inventory state)
  (if (eq? state 'carrying) '("Wooden keepsake") '()))
(define (%jrpg-quest-visible? state scene)
  (and (eq? state 'searching) (eq? scene 'mosswater)))
(define (%jrpg-quest-action state scene column row moving paused modal menu target)
  (and (not (or moving paused modal menu))
    (or target
        (and (%jrpg-quest-visible? state scene)
             (<= (+ (abs (- column 8)) (abs (- row 20))) 1)
             'keepsake))))
(define (%jrpg-quest-talk state scene role)
  (if (and (eq? scene 'inn) (eq? role 'child))
      (%jrpg-quest-apply state (if (eq? state 'carrying) 'return 'start))
      state))
(define (%jrpg-quest-dialogue state role fallback)
  (let ((message
    (case role
      ((child)
       (case state
         ((carrying) "You found it! Thank you for bringing it back.")
         ((completed) "My wooden keepsake is home again. Thank you!")
         (else "I lost my wooden keepsake near the ponds. Will you find it?")))
      ((guest)
       (if (eq? state 'completed)
           "Pip is happy to have the wooden keepsake back. Thank you."
           "Try the east bank of the pond southwest of the crossroads."))
      (else #f))))
    (if message (list (car fallback) message) fallback)))

;; A clue can be heard before Pip asks, but cannot start the quest itself.
(define (%jrpg-clue-heard? heard? state scene role)
  (or heard? (and (eq? scene 'inn) (eq? role 'guest) (not (eq? state 'completed)))))

(define (%jrpg-panel key state heard?)
  (if (eq? key 'i)
      (let ((items (%jrpg-quest-inventory state)))
        (list "Inventory"
          (if (null? items) "Inventory is empty."
              (string-append (car items) "\nA little wooden treasure belonging to Pip."))))
      (list "Quest Journal"
        (case state
          ((searching) (string-append "Pip's keepsake - Active\nFind the wooden keepsake near the ponds."
            (if heard? "\nMara: Try the east bank of the pond southwest of the crossroads." "")))
          ((carrying) "Pip's keepsake - Active\nReturn the wooden keepsake to Pip.")
          ((completed) "Pip's keepsake - Completed.")
          (else "No quests yet.")))))

;;; Quest indicators are projections of existing state, not interaction targets.
(define (%jrpg-glyph state heard? role)
  (case role
    ((child) (and (memq state '(not-started carrying)) "!"))
    ((guest) (and (not heard?) (memq state '(not-started searching)) "?"))
    (else #f)))

;; Sprite centers and the pinned CP437 8x12 grid share the page origin.
(define (%jrpg-glyph-cell x y width height cols rows obstacles)
  (let* ((col (exact (floor (/ x 8)))) (row (- (exact (floor (/ (- y 50) 12))) 1))
         (left (* col 8)) (top (* row 12)))
    (and (<= 32 x (- width 32)) (<= 48 y (- height 48))
         (<= 0 col) (< col cols) (<= 2 row) (< row (- rows 1))
         (<= (+ left 8) width) (<= (+ top 12) height)
         (let clear ((points obstacles))
           (if (null? points) (list col row)
               (let ((cx (caar points)) (cy (cadar points)))
                 (and (or (<= (+ cx 32) left) (<= (+ left 8) (- cx 32))
                          (<= (+ cy 48) top) (<= (+ top 12) (- cy 48)))
                      (clear (cdr points)))))))))

(define (%jrpg-glyph-pair offer clue)
  (append (if offer (list (append offer '("!"))) '())
          (if (and clue (not (equal? offer clue))) (list (append clue '("?"))) '())))

;; The complete motion envelope is stable across an animation cycle.
(define (%jrpg-icon-center role x y w h obstacles)
  (let ((cx (+ (exact (round x)) (if (eq? role 'child) 1 0)))
        (cy (- (exact (round y)) (case role ((child) 43) ((villager-1) 68) (else 58)))))
    (and (<= 32 x (- w 32)) (<= 48 y (- h 48))
         (<= 12 cx (- w 12)) (<= 42 cy (- (* 12 (quotient h 12)) 30))
         (not (any (lambda (point)
                     (and (< (abs (- cx (car point))) 44)
                          (< (abs (- cy (cadr point))) 66))) obstacles))
         (list cx cy))))
(define (%jrpg-icon-clue offer clue)
  (and clue (or (not offer) (>= (abs (- (car offer) (car clue))) 24)
                (>= (abs (- (cadr offer) (cadr clue))) 36)) clue))
(define (%jrpg-bob ms)
  (vector-ref '#(0 0 1 1 2 2 2 3 3 3 3 3 3 3 2 2 2 1 1 0
                 0 0 -1 -1 -2 -2 -2 -3 -3 -3 -3 -3 -3 -3 -2 -2 -2 -1 -1 0)
              (quotient (modulo ms 2000) 50)))

;; Feedback is derived once at the committed transition, never at paint or close.
(define (%jrpg-feedback before after heard-before heard-after)
  (cond
    ((and (eq? before 'not-started) (eq? after 'searching)) 'quest-start)
    ((and (eq? before 'searching) (eq? after 'carrying)) 'quest-pickup)
    ((and (eq? before 'carrying) (eq? after 'completed)) 'quest-done)
    ((and (eq? before 'searching) (eq? after 'searching) (not heard-before) heard-after) 'quest-clue)
    (else #f)))
(define (%jrpg-notice event)
  (case event
    ((errand-start) "Quest started: The Long Way Home")
    ((errand-delivered) "Journal updated: Return to Orin")
    ((errand-done) "Quest complete: The Long Way Home")
    ((quest-start) "Quest started: Pip's keepsake")
    ((quest-clue) "Journal updated: New clue")
    ((quest-pickup) "Item acquired: Wooden keepsake")
    ((quest-done) "Quest complete: Pip's keepsake")
    (else #f)))
(define (%jrpg-notice-time left elapsed active?)
  (if active? (max 0 (- left elapsed)) left))

;; The Long Way Home (#17). The third run-owned field tracks only the errand.
(define (%jrpg-errand-next state scene role completed?)
  (cond
    ((not completed?) state)
    ((and (eq? state 'locked) (eq? scene 'inn) (eq? role 'child)) 'available)
    ((and (eq? state 'available) (eq? scene 'inn) (eq? role 'manager)) 'delivering)
    ((and (eq? state 'delivering) (eq? scene 'mosswater) (eq? role 'villager-1)) 'returning)
    ((and (eq? state 'returning) (eq? scene 'inn) (eq? role 'manager)) 'finished)
    (else state)))
(define (%jrpg-rowan? state scene role)
  (and (eq? scene 'mosswater) (eq? role 'villager-1)
       (memq state '(delivering returning finished))))
(define (%jrpg-story-dialogue state scene role fallback)
  (cond
    ((and (eq? scene 'inn) (eq? role 'manager))
     (let ((line (case state
       ((available) "Pip asked me to thank Rowan for walking him home. Would you tell them? They patrol the village trails.")
       ((delivering) "Look for Rowan on the village trails. They make sure everyone gets home safely.")
       ((returning) "So that's why Pip's been drawing little maps on my napkins. I'd better buy him a notebook.")
       (else #f))))
       (if line (list (car fallback) line) fallback)))
    ((%jrpg-rowan? state scene role)
     (list "Rowan" (case state
       ((delivering) "Pip thinks I walked him home? I was lost in the fog. He counted the turns for me. Tell Orin we helped each other.")
       ((returning) "Tell Orin we helped each other.")
       (else "I still count the turns the way Pip taught me."))))
    (else fallback)))
(define (%jrpg-story-glyph pip heard? role state)
  (if (and (eq? role 'manager) (memq state '(available returning))) "!"
      (%jrpg-glyph pip heard? role)))
(define (%jrpg-scene-glyph scene pip heard? role state)
  (cond
    ((eq? scene 'inn) (%jrpg-story-glyph pip heard? role state))
    ((and (eq? scene 'mosswater) (eq? role 'villager-1) (eq? state 'delivering)) "?")
    (else #f)))
(define (%jrpg-objective state)
  (case state
    ((delivering) "Thank Rowan on the village trails.")
    ((returning) "Tell Orin at the inn how Pip helped.")
    (else #f)))
(define (%jrpg-story-panel key pip heard? state)
  (let ((base (%jrpg-panel key pip heard?)))
    (if (and (eq? key 'q) (memq state '(delivering returning finished)))
        (list (car base) (string-append "The Long Way Home - "
          (if (eq? state 'finished) "Completed." (string-append "Active\n" (%jrpg-objective state)))
          "\n" (cadr base))) base)))
(define (%jrpg-story-event before after)
  (cond ((and (eq? before 'available) (eq? after 'delivering)) 'errand-start)
        ((and (eq? before 'delivering) (eq? after 'returning)) 'errand-delivered)
        ((and (eq? before 'returning) (eq? after 'finished)) 'errand-done)
        (else #f)))
(define (%jrpg-story-cue event)
  (case event
    ((errand-start) 'quest-start)
    ((errand-delivered) 'quest-clue)
    ((errand-done) 'quest-done)
    (else event)))
