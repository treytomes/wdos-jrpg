;;; Disposable PNG acceleration only: never load executable cache data.
;;; Bump the format when raster/atlas algorithms change without changing SVG.
(define jrpg-asset-cache-enabled? (make-parameter #t))
(define jrpg-villager-seed (make-parameter #f (lambda (seed)
  (unless (or (not seed) (and (integer? seed) (exact? seed)))
    (error "JRPG: villager seed must be an exact integer or #f"))
  seed)))
(define jrpg-asset-cache-stats '#(0 0 0 0)) ; hits, generated, saved, write refusals
(define (%jrpg-cache-fingerprint text)
  ;; Two independent bounded integer hashes; filenames contain no source text.
  (let loop ((i 0) (a 17) (b 29))
    (if (= i (string-length text))
        (string-append (number->string a 16) "-" (number->string b 16))
        (let ((code (char->integer (string-ref text i))))
          (loop (+ i 1) (modulo (+ (* a 131) code) 2147483647)
                       (modulo (+ (* b 137) code) 2147483629))))))
(define (%jrpg-cache-name kind width height inputs)
  (string-append "v1-" kind "-" (number->string width) "x" (number->string height)
    "-" (%jrpg-cache-fingerprint (with-output-to-string (lambda () (write inputs)))) ".png"))
(define (%jrpg-cache-admit? kind width height count)
  (cond
    ((and (equal? kind "villager") (= width 64) (= height 96) (< count 96)) #t)
    ((and (equal? kind "furnishing") (= width 64) (= height 128) (< count 7)) #t)
    ((and (equal? kind "furnishing") (= width 64) (= height 160) (< count 1)) #t)
    ((and (equal? kind "offer") (= width 24) (= height 30) (< count 1)) #t)
    ((and (equal? kind "clue") (= width 24) (= height 30) (< count 1)) #t)
    ((and (equal? kind "keepsake") (= width 64) (= height 64) (< count 1)) #t)
    (else #f)))

;; Snapshot the numeric recipe so a later edit cannot mutate an existing key.
;; The renderer is fixed for this standalone run; documents are never retained.
(define (%jrpg-frame-key recipe frame direction pose)
  (list 'villager-art-v1 (vector->list recipe) frame direction pose 64 96))

(define (%jrpg-image-cache enabled . options)
  (let* ((session? (and (pair? options) (car options)))
         (directory (if session? "/tmp/mosswater-v6/" (string-append %jrpg-project-root "cache/")))
         (ready #f) (writable #t) (owned '()) (names '()))
    (define (count! index)
      (vector-set! jrpg-asset-cache-stats index (+ 1 (vector-ref jrpg-asset-cache-stats index))))
    (define (session-ready?)
      (or ready
          (and writable
            (guard (e (else (set! writable #f) #f))
              (if (file-exists? "/tmp/mosswater-v6") (begin (set! writable #f) #f)
                  (begin (make-directory "/tmp/mosswater-v6") (set! ready #t) #t))))))
    (define (session-path kind w h inputs)
      (and (%jrpg-cache-admit? kind w h 0) (session-ready?)
        (let* ((key (and (procedure? inputs) (inputs 'key)))
               (known (and key (assoc key names))))
          (if known (cdr known)
              (let* ((full (if key (inputs 'full) inputs))
                     (path (string-append directory (%jrpg-cache-name kind w h full)))
                     (bucket (list kind w h)))
                (and (or (assoc path owned)
                         (and writable
                           (%jrpg-cache-admit? kind w h
                             (length (filter (lambda (p) (equal? bucket (cdr p))) owned)))
                           (guard (e (else #f)) (not (file-exists? path)))
                           (begin (set! owned (cons (cons path bucket) owned)) #t)))
                     (begin
                       (when (and key (< (length names) 96))
                         (set! names (cons (cons key path) names)))
                       path)))))))
    (define (read-image path width height)
      ;; Only the optional PNG read may fail softly. Never swallow teardown.
      (let ((image (guard (e (else #f)) (load-image path))) (transferred #f))
        (and image
          (dynamic-wind (lambda () #f)
            (lambda ()
              (and (= (image-width image) width) (= (image-height image) height)
                   (begin (set! transferred #t) image)))
            (lambda () (unless transferred (release-image! image)))))))
    (set! jrpg-asset-cache-stats (vector 0 0 0 0))
    (lambda (kind width height inputs generate)
      (let ((path (and enabled
                    (if session? (session-path kind width height inputs)
                        (string-append directory (%jrpg-cache-name kind width height inputs)))))
            (image #f) (transferred #f))
        (dynamic-wind (lambda () #f)
          (lambda ()
            (set! image (and path (read-image path width height)))
            (if image (count! 0)
                (begin
                  (set! image (generate))
                  (count! 1)
                  ;; Stop writing after a refusal, including private I/O quarantine.
                  (when (and path writable)
                    (guard (e (else (set! writable #f) (count! 3)))
                      (unless ready
                        (unless (directory? directory) (make-directory directory))
                        (set! ready #t))
                      (save-image image path)
                      (count! 2)))))
            (set! transferred #t)
            image)
          ;; Abort during optional PNG I/O must not orphan the generated image.
          (lambda () (when (and image (not transferred)) (release-image! image))))))))
