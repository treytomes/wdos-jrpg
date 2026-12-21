;;; Generated snapshot from games/villager/parts.lisp; use tools/vendor-villager.mjs.
;;; Interchangeable SVG groups, in back-to-front order. No use/symbol dependency.
;;; 16x24 authoring units -> 64x96 pixels; feet anchor (32,92).
(define (villager-group id fill shapes)
  (string-append "<g id=\"" id "\" fill=\"" fill "\">" shapes "</g>"))
(define villager-directions '#(south north east west))
(define (villager-direction-index direction)
  (let loop ((i 0))
    (cond ((= i 4) (error "villager: invalid direction"))
          ((eq? (vector-ref villager-directions i) direction) i)
          (else (loop (+ i 1))))))
(define (villager-frame-index direction pose)
  (unless (and (integer? pose) (exact? pose) (<= 0 pose 2)) (error "villager: invalid pose"))
  (+ (* (villager-direction-index direction) 3) pose))
(define (villager-walk-pose elapsed)
  (unless (and (integer? elapsed) (exact? elapsed) (<= 0 elapsed)) (error "villager: invalid animation time"))
  (vector-ref '#(0 1 0 2) (modulo (quotient elapsed 160) 4)))
(define (%villager-swing pose amount)
  (case pose ((1) amount) ((2) (- amount)) (else 0)))
(define (%villager-limb id x y angle shapes)
  (string-append "<g id=\"" id "\" transform=\"rotate("
    (number->string angle) " " (number->string x) " " (number->string y) ")\">" shapes "</g>"))
(define (%villager-depth-phase pose north? left? arm?)
  ;; A sagittal swing projects as foreshortening, not sideways abduction.
  (* (%villager-swing pose 1) (if north? -1 1) (if left? 1 -1) (if arm? -1 1)))
(define (%villager-depth-limb id pivot phase shortened shapes)
  ;; Anchor at the hip/shoulder; preserve every x coordinate. One limb reaches
  ;; the ground while the other lifts/recedes. Neutral pose is unchanged.
  (string-append "<g id=\"" id "\" transform=\"translate(0 "
    (number->string pivot) ") scale(1 " (if (< phase 0) shortened "1")
    ") translate(0 " (number->string (- pivot)) ")\" opacity=\""
    (if (< phase 0) "0.88" "1") "\">" shapes "</g>"))
(define (%villager-head-open recipe)
  (if (eq? (villager-value recipe 'body) 'child)
      "<g transform=\"translate(8 6.3) scale(1.35) translate(-8 -6.3)\">"
      "<g>"))
(define (%villager-face recipe side?)
  (let ((facial (villager-value recipe 'facial-hair)) (mouth (villager-value recipe 'mouth)))
    (string-append "<g id=\"face\" fill=\"#282935\">"
      (if side? "<rect x=\"9.5\" y=\"5.8\" width=\"0.7\" height=\"0.9\"/>"
        "<rect x=\"6\" y=\"6\" width=\"0.7\" height=\"0.9\"/><rect x=\"9.3\" y=\"6\" width=\"0.7\" height=\"0.9\"/>")
      (villager-group "facial-hair" (villager-value recipe 'hair-color)
        (string-append
          (if (memq facial '(beard both))
            (if side? "<path d=\"M7 7.8Q8 9 10.8 8.2L10.3 9.5Q8.3 10.3 6.5 8.5Z\"/>"
              "<path d=\"M5.6 7.8Q6 8.6 7 8.8H9Q10 8.6 10.4 7.8L10.2 9Q8 11 5.8 9Z\"/>") "")
          (if (memq facial '(mustache both))
            (if side? "<path d=\"M9.2 7.1Q10 6.8 11.1 7.2L10.9 7.8Q9.8 7.7 9.2 7.5Z\"/>"
              "<path d=\"M6.8 7.4Q7.5 7 8 7.4Q8.5 7 9.2 7.4L9.1 8.1Q8.5 8.4 8 7.8Q7.5 8.4 6.9 8.1Z\"/>") "")))
      "<g id=\"mouth\">"
      (if side?
        (case mouth
          ((smile) "<path d=\"M10 7.6Q10.5 8.3 11 7.6\" fill=\"none\" stroke=\"#282935\" stroke-width=\"0.35\"/>")
          ((frown) "<path d=\"M10 8Q10.5 7.3 11 8\" fill=\"none\" stroke=\"#282935\" stroke-width=\"0.35\"/>")
          (else "<rect x=\"10\" y=\"7.6\" width=\"0.8\" height=\"0.4\"/>"))
        (case mouth
          ((smile) "<path d=\"M7 8Q8 9.2 9 8\" fill=\"none\" stroke=\"#282935\" stroke-width=\"0.35\"/>")
          ((frown) "<path d=\"M7 8.7Q8 7.4 9 8.7\" fill=\"none\" stroke=\"#282935\" stroke-width=\"0.35\"/>")
          (else "<path d=\"M7 8H9V8.4H7Z\"/>")))
      "</g></g>")))
(define (%villager-accessory-layer recipe north? side?)
  (let ((items (villager-value recipe 'accessory)))
    (string-append "<g id=\"accessory\">"
      (if (memq 'bag items)
        (string-append "<g id=\"accessory-bag\" fill=\"#986436\">"
          (cond (side? "<path d=\"M6.5 10L9 17\" fill=\"none\" stroke=\"#593b2c\" stroke-width=\"0.7\"/><rect x=\"6\" y=\"15\" width=\"4\" height=\"4.5\" rx=\"0.5\"/><rect x=\"6\" y=\"16\" width=\"4\" height=\"1\" fill=\"#c99b60\"/>")
            (north? "<path d=\"M11 10L5 17\" fill=\"none\" stroke=\"#593b2c\" stroke-width=\"0.7\"/><rect x=\"2.5\" y=\"15\" width=\"3.5\" height=\"4.5\" rx=\"0.5\"/><path d=\"M2.5 16H6V17H2.5Z\" fill=\"#c99b60\"/>")
            (else "<path d=\"M5 10L11 17\" fill=\"none\" stroke=\"#593b2c\" stroke-width=\"0.7\"/><rect x=\"10\" y=\"15\" width=\"3.5\" height=\"4.5\" rx=\"0.5\"/><path d=\"M10 16H13.5V17H10Z\" fill=\"#c99b60\"/>")) "</g>") "")
      (if (memq 'scarf items)
        (string-append "<g id=\"accessory-scarf\" fill=\"#e3aa57\">"
          (cond (side? "<path d=\"M6.5 9.5H10V11H9.5V14H8V11H6.5Z\"/>")
            (north? "<rect x=\"5.5\" y=\"9.5\" width=\"5\" height=\"1.5\"/>")
            (else "<path d=\"M5.5 9.5Q8 11 10.5 9.5V11H8.5V14H7V11H5.5Z\"/>")) "</g>") "")
      "</g>")))
(define (%villager-front recipe pose north?)
  (villager-check recipe)
  (let* ((skin (villager-value recipe 'skin))
         (hair (villager-value recipe 'hair-color))
         (shirt (villager-value recipe 'shirt-color))
         (pants (villager-value recipe 'pants-color))
         (boots (villager-value recipe 'boots-color))
         (style (villager-value recipe 'hair))
         (outfit (villager-value recipe 'outfit))
         (broad? (eq? (villager-value recipe 'body) 'broad)))
    (string-append
      (%villager-head-open recipe)
      (villager-group "hair-back" hair
        (case style
          ((long) "<rect x=\"3.8\" y=\"4\" width=\"8.4\" height=\"10\" rx=\"2\"/>")
          ((bun) "<circle cx=\"8\" cy=\"2\" r=\"1.8\"/>")
          (else ""))) "</g>"
      (%villager-depth-limb "left-leg" 17 (%villager-depth-phase pose north? #t #f) "0.78"
        (string-append (villager-group "left-trousers" pants "<rect x=\"5\" y=\"16\" width=\"2.5\" height=\"6\"/>")
          (villager-group "left-boot" boots "<path d=\"M5 21H7.5V23H4.5V22Z\"/>")))
      (%villager-depth-limb "right-leg" 17 (%villager-depth-phase pose north? #f #f) "0.78"
        (string-append (villager-group "right-trousers" pants "<rect x=\"8.5\" y=\"16\" width=\"2.5\" height=\"6\"/>")
          (villager-group "right-boot" boots "<path d=\"M8.5 21H11V22L11.5 23H8.5Z\"/>")))
      (%villager-depth-limb "left-arm" 10 (%villager-depth-phase pose north? #t #t) "0.82"
        (string-append (villager-group "left-sleeve" shirt
          (if broad? "<path d=\"M4 10L2.5 11V15H4.5V12H5V10Z\"/>"
                     "<path d=\"M5 10L3 11V15H5V12H6V10Z\"/>"))
          (villager-group "left-hand" skin
            (if broad? "<rect x=\"2.5\" y=\"14.5\" width=\"2\" height=\"2\" rx=\"0.6\"/>"
                       "<rect x=\"3\" y=\"14.5\" width=\"2\" height=\"2\" rx=\"0.6\"/>"))))
      (%villager-depth-limb "right-arm" 10 (%villager-depth-phase pose north? #f #t) "0.82"
        (string-append (villager-group "right-sleeve" shirt
          (if broad? "<path d=\"M12 10L13.5 11V15H11.5V12H11V10Z\"/>"
                     "<path d=\"M11 10L13 11V15H11V12H10V10Z\"/>"))
          (villager-group "right-hand" skin
            (if broad? "<rect x=\"11.5\" y=\"14.5\" width=\"2\" height=\"2\" rx=\"0.6\"/>"
                       "<rect x=\"11\" y=\"14.5\" width=\"2\" height=\"2\" rx=\"0.6\"/>"))))
      (villager-group "clothes" shirt
        (case outfit
          ((dress) "<path d=\"M5 10H11L13 20H3Z\"/>")
          ((shirt) (if broad? "<rect x=\"4\" y=\"10\" width=\"8\" height=\"7\"/>"
                                  "<rect x=\"5\" y=\"10\" width=\"6\" height=\"7\"/>"))
          (else (if broad? "<path d=\"M4 10H12V19H4Z\"/>" "<path d=\"M5 10H11L12 19H4Z\"/>"))))
      (if north?
        "<g id=\"trim\" fill=\"#e7cd8c\"><rect x=\"5\" y=\"15.5\" width=\"6\" height=\"0.6\"/></g>"
        "<g id=\"trim\" fill=\"#e7cd8c\"><rect x=\"5\" y=\"15.5\" width=\"6\" height=\"0.6\"/><rect x=\"7.8\" y=\"11\" width=\"0.5\" height=\"3\"/></g>")
      (%villager-head-open recipe)
      (villager-group "head" skin
        "<rect x=\"6.5\" y=\"8\" width=\"3\" height=\"3\"/><ellipse cx=\"8\" cy=\"6.3\" rx=\"3.3\" ry=\"3.6\"/><circle cx=\"4.7\" cy=\"6.5\" r=\"0.7\"/><circle cx=\"11.3\" cy=\"6.5\" r=\"0.7\"/>")
      (villager-group "hair-front" hair
        (if north? (case style
          ((bald) "")
          ((long) "<path d=\"M4 4Q4 2 8 2Q12 2 12 4V12H4Z\"/>")
          ((bun) "<ellipse cx=\"8\" cy=\"5\" rx=\"3.5\" ry=\"3\"/><circle cx=\"8\" cy=\"2\" r=\"1.8\"/>")
          (else "<ellipse cx=\"8\" cy=\"5\" rx=\"3.5\" ry=\"3\"/>"))
        (case style
          ((bald) "")
          ((long) "<path d=\"M4.5 7V4Q5 2 8 2Q11 2 11.5 4V7H10.5V4.5L7 4L5.5 5V7Z\"/>")
          ((bun) "<path d=\"M4.5 5V4Q5 2 8 2Q11 2 11.5 4V5L9 4L7.5 5L6 4Z\"/>")
          (else "<path d=\"M4.5 5V4Q5 2 8 2Q11 2 11.5 4V5L10 4.5L9 5L7 4.5L5.5 5.5Z\"/>"))))
      (if north? "" (%villager-face recipe #f)) "</g>"
      (%villager-accessory-layer recipe north? #f))))

(define (%villager-side recipe pose)
  (let* ((skin (villager-value recipe 'skin)) (hair (villager-value recipe 'hair-color))
         (shirt (villager-value recipe 'shirt-color)) (pants (villager-value recipe 'pants-color))
         (boots (villager-value recipe 'boots-color)) (style (villager-value recipe 'hair))
         (outfit (villager-value recipe 'outfit)) (broad? (eq? (villager-value recipe 'body) 'broad)))
    (string-append
      "<g id=\"far-limbs\" opacity=\"0.7\">"
      (%villager-limb "far-leg" 7.3 17 (%villager-swing pose 18)
        (string-append (villager-group "far-trousers" pants "<rect x=\"6.3\" y=\"16\" width=\"2\" height=\"6\"/>")
          (villager-group "far-boot" boots "<path d=\"M6.3 21H8.3L9.3 22V23H6.3Z\"/>")))
      (%villager-limb "far-arm" 7 10 (%villager-swing pose -24)
        (string-append (villager-group "far-sleeve" shirt "<rect x=\"6\" y=\"10\" width=\"2\" height=\"5\"/>")
          (villager-group "far-hand" skin "<rect x=\"6\" y=\"14.5\" width=\"2\" height=\"2\" rx=\"0.6\"/>")))
      "</g>"
      (%villager-head-open recipe)
      (villager-group "hair-back" hair
        (case style ((long) "<rect x=\"5.3\" y=\"4\" width=\"3.5\" height=\"9\" rx=\"1.4\"/>")
          ((bun) "<circle cx=\"5.7\" cy=\"2.5\" r=\"1.6\"/>") (else ""))) "</g>"
      (%villager-limb "near-leg" 8.5 17 (%villager-swing pose -18)
        (string-append (villager-group "near-trousers" pants "<rect x=\"7.5\" y=\"16\" width=\"2\" height=\"6\"/>")
          (villager-group "near-boot" boots "<path d=\"M7.5 21H9.5L10.5 22V23H7.5Z\"/>")))
      (villager-group "clothes" shirt
        (case outfit
          ((dress) (if broad? "<path d=\"M5.5 10H10.5L12 20H4Z\"/>" "<path d=\"M6 10H10L11.5 20H4.5Z\"/>"))
          ((shirt) (if broad? "<rect x=\"5.5\" y=\"10\" width=\"5\" height=\"7\"/>"
                                  "<rect x=\"6\" y=\"10\" width=\"4\" height=\"7\"/>"))
          (else (if broad? "<path d=\"M5.5 10H10.5L11 19H5Z\"/>" "<path d=\"M6 10H10L10.5 19H5.5Z\"/>"))))
      "<g id=\"trim\" fill=\"#e7cd8c\"><rect x=\"6\" y=\"15.5\" width=\"4\" height=\"0.6\"/></g>"
      (%villager-head-open recipe)
      (villager-group "head" skin
        "<rect x=\"7\" y=\"8\" width=\"2.5\" height=\"3\"/><ellipse cx=\"8.2\" cy=\"6.2\" rx=\"2.7\" ry=\"3.5\"/><path d=\"M10.5 5.5L12 6.5L10.5 7Z\"/>")
      (villager-group "hair-front" hair
        (case style
          ((bald) "")
          ((long) "<path d=\"M5.5 7V4Q6 2 8 2Q10.5 2 10.8 4L9.5 4.5L7 4V7Z\"/>")
          ((bun) "<path d=\"M5.5 6V4Q6 2 8 2Q10.5 2 10.8 4L9 4L7 4.5V6Z\"/><circle cx=\"5.7\" cy=\"2.5\" r=\"1.6\"/>")
          (else "<path d=\"M5.5 6V4Q6 2 8 2Q10.5 2 10.8 4L9.5 4.5L8 4L6.5 5V6Z\"/>")))
      (%villager-face recipe #t) "</g>"
      (%villager-accessory-layer recipe #f #t)
      (%villager-limb "near-arm" 8.5 10 (%villager-swing pose 24)
        (string-append (villager-group "near-sleeve" shirt "<rect x=\"7.5\" y=\"10\" width=\"2\" height=\"5\"/>")
          (villager-group "near-hand" skin "<rect x=\"7.5\" y=\"14.5\" width=\"2\" height=\"2\" rx=\"0.6\"/>"))))))

(define (villager-svg recipe . options)
  "(villager-svg recipe [direction [pose]]) -> SVG text; pose 0 standing, 1/2 alternating steps."
  (villager-check recipe)
  (when (> (length options) 2) (error "villager: too many SVG options"))
  (let* ((direction (if (pair? options) (car options) 'south))
         (pose (if (and (pair? options) (pair? (cdr options))) (cadr options) 0)))
    (villager-frame-index direction pose)
    (string-append
      "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"64\" height=\"96\" viewBox=\"0 0 16 24\">"
      (if (eq? (villager-value recipe 'body) 'child)
        "<ellipse id=\"shadow\" cx=\"8\" cy=\"23\" rx=\"3.7\" ry=\"0.7\" fill=\"#172331\" opacity=\"0.3\"/><g id=\"child-build\" transform=\"translate(8 23) scale(0.72) translate(-8 -23)\">"
        "<ellipse id=\"shadow\" cx=\"8\" cy=\"23\" rx=\"5\" ry=\"0.7\" fill=\"#172331\" opacity=\"0.3\"/><g>")
      "<g id=\"facing-" (symbol->string direction) "\"><g id=\"pose-" (number->string pose) "\">"
      (case direction
        ((south) (%villager-front recipe pose #f))
        ((north) (%villager-front recipe pose #t))
        ((east) (%villager-side recipe pose))
        ((west) (string-append "<g transform=\"translate(16 0) scale(-1 1)\">"
                              (%villager-side recipe pose) "</g>")))
      "</g></g></g></svg>")))
