#include "whisper.h"

void * whisper_bridge_init(const char * path) {
    struct whisper_context_params cparams = whisper_context_default_params();
    cparams.use_gpu = true;
    return (void *)whisper_init_from_file_with_params(path, cparams);
}

int whisper_bridge_full_streaming(void * ctx, const float * samples, int n_samples, const char * language) {
    struct whisper_full_params wparams = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    wparams.print_realtime = false;
    wparams.print_progress = false;
    wparams.print_timestamps = false;
    wparams.print_special = false;
    wparams.single_segment = true;
    wparams.no_timestamps = true;
    wparams.no_speech_thold = 0.6f;
    wparams.language = language;
    wparams.initial_prompt = "Well,";
    wparams.suppress_blank = true;
    wparams.suppress_nst = true;
    wparams.entropy_thold = 2.4f;
    wparams.logprob_thold = -1.0f;
    return whisper_full((struct whisper_context *)ctx, wparams, samples, n_samples);
}

int whisper_bridge_full_final(void * ctx, const float * samples, int n_samples) {
    struct whisper_full_params wparams = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    wparams.print_realtime = false;
    wparams.print_progress = false;
    wparams.print_timestamps = false;
    wparams.print_special = false;
    wparams.single_segment = false;
    wparams.no_timestamps = true;
    wparams.no_speech_thold = 0.6f;
    wparams.language = "en";
    wparams.initial_prompt = "Well,";
    wparams.suppress_blank = true;
    wparams.suppress_nst = true;
    wparams.entropy_thold = 2.4f;
    wparams.logprob_thold = -1.0f;
    return whisper_full((struct whisper_context *)ctx, wparams, samples, n_samples);
}

float whisper_bridge_segment_no_speech_prob(void * ctx, int i) {
    return whisper_full_n_segments((struct whisper_context *)ctx) > i
        ? whisper_full_get_segment_no_speech_prob((struct whisper_context *)ctx, i)
        : 1.0f;
}

void whisper_bridge_free(void * ctx) {
    whisper_free((struct whisper_context *)ctx);
}

int whisper_bridge_n_segments(void * ctx) {
    return whisper_full_n_segments((struct whisper_context *)ctx);
}

const char * whisper_bridge_segment_text(void * ctx, int i) {
    return whisper_full_n_segments((struct whisper_context *)ctx) > i
        ? whisper_full_get_segment_text((struct whisper_context *)ctx, i)
        : NULL;
}

void whisper_bridge_reset_timings(void * ctx) {
    whisper_reset_timings((struct whisper_context *)ctx);
}

int whisper_bridge_lang_id(const char * lang) {
    return whisper_lang_id(lang);
}
