#ifndef whisper_bridge_h
#define whisper_bridge_h

#include "whisper.h"

void * whisper_bridge_init(const char * path);
int whisper_bridge_full_streaming(void * ctx, const float * samples, int n_samples, const char * language);
int whisper_bridge_full_final(void * ctx, const float * samples, int n_samples);
float whisper_bridge_segment_no_speech_prob(void * ctx, int i);
void whisper_bridge_free(void * ctx);
int whisper_bridge_n_segments(void * ctx);
const char * whisper_bridge_segment_text(void * ctx, int i);
void whisper_bridge_reset_timings(void * ctx);
int whisper_bridge_lang_id(const char * lang);

#endif /* whisper_bridge_h */
