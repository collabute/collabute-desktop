#include "CollabuteAEC3.h"

#include <memory>

#include "api/audio/echo_canceller3_config.h"
#include "modules/audio_processing/aec3/echo_canceller3.h"
#include "modules/audio_processing/audio_buffer.h"
#include "modules/audio_processing/include/audio_processing.h"
#include "rtc_base/logging.h"

struct CLAec {
  explicit CLAec(int rate)
      : frame_size(rate / 100),
        stream_config(rate, 1),
        canceller(webrtc::EchoCanceller3Config(), rate, 1, 1),
        render(rate, 1, rate, 1, rate, 1),
        capture(rate, 1, rate, 1, rate, 1) {}

  const int frame_size;
  const webrtc::StreamConfig stream_config;
  webrtc::EchoCanceller3 canceller;
  webrtc::AudioBuffer render;
  webrtc::AudioBuffer capture;
};

extern "C" {

CLAec *cl_aec_create(int sample_rate_hz) {
  // Above 16 kHz AEC3 needs the audio split into bands, which this shim
  // doesn't do.
  if (sample_rate_hz != 16000) {
    return nullptr;
  }
  // The helper's stderr carries its own JSON log lines; keep WebRTC's out.
  rtc::LogMessage::LogToDebug(rtc::LS_NONE);
  return new CLAec(sample_rate_hz);
}

void cl_aec_destroy(CLAec *aec) { delete aec; }

int cl_aec_frame_size(const CLAec *aec) { return aec ? aec->frame_size : 0; }

void cl_aec_process_frame(CLAec *aec, const float *render, const float *capture, float *out) {
  if (!aec || !render || !capture || !out) return;
  aec->render.CopyFrom(&render, aec->stream_config);
  aec->capture.CopyFrom(&capture, aec->stream_config);
  aec->canceller.AnalyzeRender(&aec->render);
  aec->canceller.AnalyzeCapture(&aec->capture);
  aec->canceller.ProcessCapture(&aec->capture, false);
  aec->capture.CopyTo(aec->stream_config, &out);
}

void cl_aec_get_metrics(CLAec *aec, double *erl_db, double *erle_db, int *delay_ms) {
  if (!aec) return;
  const auto metrics = aec->canceller.GetMetrics();
  if (erl_db) *erl_db = metrics.echo_return_loss;
  if (erle_db) *erle_db = metrics.echo_return_loss_enhancement;
  if (delay_ms) *delay_ms = metrics.delay_ms;
}

}  // extern "C"
