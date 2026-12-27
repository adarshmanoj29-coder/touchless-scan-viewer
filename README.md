# Touchless scan viewer

Move, turn, zoom and slice a 3D head scan with your hands, using only a webcam. Nothing is touched.

**Try it:** https://adarshmanoj29-coder.github.io/touchless-scan-viewer/

## The problem

In an operating room, a surgeon with sterile gloves cannot simply use a mouse or keyboard to look through a scan. This prototype explores how hand gestures could do that job.

## Two gesture styles

| | How it works | Strength | Weakness |
|---|---|---|---|
| Pinch and drag | Pinch to grab the scan, then pull it | Only moves when you mean it | Long distances need several pulls |
| Hand height | The height of the open hand sets the slice, a fist locks it | One movement reaches any slice | The hand must stay up, and small movements count |

In both styles, a thumbs up held for 0.8 seconds confirms, and pinching with both hands zooms.

## Design decisions

- **Always show the state.** The label says what the system sees: no hand, moving, locked or confirmed.
- **Confirm needs time.** Holding the thumbs up fills a bar, so a quick movement does not confirm by accident.
- **No flicker.** A pinch starts at one finger distance and ends at a larger one.
- **No jump on release.** Opening or closing the hand moves it a little, so the slice goes back to where it was just before.
- **Calm but quick.** A One Euro filter smooths a resting hand and follows a fast one.
- **Light matters.** The camera brightness is shown, because lighting changes in real rooms.

## Limits

- A gesture prototype on a screen, not a headset app
- A synthetic head made from simple shapes, no patient data, not for medical use
- Not yet tested with users or clinicians

## Privacy

The camera picture is processed in your browser and is not uploaded or saved.

## Built with

JavaScript, WebGL2 (ray marching) and MediaPipe Hand Landmarker. Built with AI coding support.

Run it locally: `py -m http.server 8000`, then open http://localhost:8000
