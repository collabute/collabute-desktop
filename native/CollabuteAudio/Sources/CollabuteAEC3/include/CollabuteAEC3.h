// C interface to WebRTC's AEC3 echo canceller for the CollabuteAudio helper.
// One instance cancels one mono microphone stream against one mono reference
// (what the Mac is playing). Not thread-safe: call it from one queue.
#ifndef COLLABUTE_AEC3_H
#define COLLABUTE_AEC3_H

#ifdef __cplusplus
extern "C" {
#endif

typedef struct CLAec CLAec;

/// Returns NULL for a sample rate AEC3 does not run at (16000, 32000, 48000).
CLAec *cl_aec_create(int sample_rate_hz);
void cl_aec_destroy(CLAec *aec);

/// Samples in one 10 ms frame, the only frame size cl_aec_process_frame takes.
int cl_aec_frame_size(const CLAec *aec);

/// Feeds one frame of the reference, then cancels its echo from one frame of
/// the microphone. Samples are floats in [-1, 1]. `out` may equal `capture`.
void cl_aec_process_frame(CLAec *aec, const float *render, const float *capture, float *out);

/// Echo return loss and its enhancement in dB, and the echo delay AEC3 has
/// estimated in ms.
void cl_aec_get_metrics(CLAec *aec, double *erl_db, double *erle_db, int *delay_ms);

#ifdef __cplusplus
}
#endif

#endif
