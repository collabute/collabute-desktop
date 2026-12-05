// Collabute: link-time definitions for WebRTC's AVX2 code paths on x86.
//
// AEC3 and the sinc resampler pick AVX2 only when GetCPUInfo(kAVX2) is
// non-zero, and GetCPUInfo returns 0 for kAVX2 unless WEBRTC_ENABLE_AVX2 is
// defined, which this build never does (SwiftPM cannot give single files the
// -mavx2 they need). The SSE2 paths run instead. The calls are still
// compiled, so the linker needs these symbols; reaching one is a bug.
#include "rtc_base/system/arch.h"

#if defined(WEBRTC_ARCH_X86_FAMILY) && !defined(WEBRTC_ENABLE_AVX2)

#include <cstdlib>

#include "common_audio/resampler/sinc_resampler.h"
#include "modules/audio_processing/aec3/adaptive_fir_filter.h"
#include "modules/audio_processing/aec3/adaptive_fir_filter_erl.h"
#include "modules/audio_processing/aec3/fft_data.h"
#include "modules/audio_processing/aec3/matched_filter.h"
#include "modules/audio_processing/aec3/vector_math.h"

namespace {
[[noreturn]] void Unreachable() { std::abort(); }
}  // namespace

namespace webrtc {

float SincResampler::Convolve_AVX2(const float*, const float*, const float*, double) { Unreachable(); }

void FftData::SpectrumAVX2(rtc::ArrayView<float>) const { Unreachable(); }

namespace aec3 {

void VectorMath::SqrtAVX2(rtc::ArrayView<float>) { Unreachable(); }
void VectorMath::MultiplyAVX2(rtc::ArrayView<const float>, rtc::ArrayView<const float>, rtc::ArrayView<float>) { Unreachable(); }
void VectorMath::AccumulateAVX2(rtc::ArrayView<const float>, rtc::ArrayView<float>) { Unreachable(); }

void ComputeFrequencyResponse_Avx2(size_t, const std::vector<std::vector<FftData>>&,
                                   std::vector<std::array<float, kFftLengthBy2Plus1>>*) { Unreachable(); }
void AdaptPartitions_Avx2(const RenderBuffer&, const FftData&, size_t, std::vector<std::vector<FftData>>*) { Unreachable(); }
void ApplyFilter_Avx2(const RenderBuffer&, size_t, const std::vector<std::vector<FftData>>&, FftData*) { Unreachable(); }
void ErlComputer_AVX2(const std::vector<std::array<float, kFftLengthBy2Plus1>>&, rtc::ArrayView<float>) { Unreachable(); }
void MatchedFilterCore_AVX2(size_t, float, float, rtc::ArrayView<const float>, rtc::ArrayView<const float>,
                            rtc::ArrayView<float>, bool*, float*) { Unreachable(); }

}  // namespace aec3
}  // namespace webrtc

#endif
