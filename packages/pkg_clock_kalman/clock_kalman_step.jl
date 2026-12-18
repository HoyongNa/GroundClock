# GroundClock 2-State Clock Offset & Drift Kalman Filter SSOT (0-GC, bounded static execution)
# State x = [offset_ms, drift_ppm], Measurement z = rtt_weighted_offset_ms

function clock_kalman_step(
    offset_ms::Float64,
    drift_ppm::Float64,
    p00::Float64,
    p01::Float64,
    p11::Float64,
    meas_offset_ms::Float64,
    rtt_ms::Float64,
    dt_sec::Float64
)
    # Predict: x_k = F * x_{k-1}
    pred_off = offset_ms + drift_ppm * 1.0e-3 * dt_sec
    pred_drift = drift_ppm

    dt_ms_scale = 1.0e-3 * dt_sec
    q_off = 0.04 * dt_sec
    q_drift = 0.002 * dt_sec

    np00 = p00 + 2.0 * dt_ms_scale * p01 + dt_ms_scale * dt_ms_scale * p11 + q_off
    np01 = p01 + dt_ms_scale * p11
    np11 = p11 + q_drift

    # Measurement variance scales with (rtt_ms / 2)^2
    r_var = max(0.25, (rtt_ms * 0.5) * (rtt_ms * 0.5))
    innov = meas_offset_ms - pred_off
    s_inv = 1.0 / (np00 + r_var)

    k0 = np00 * s_inv
    k1 = np01 * s_inv

    next_off = pred_off + k0 * innov
    next_drift = clamp(pred_drift + k1 * innov, -250.0, 250.0)

    up00 = (1.0 - k0) * np00
    up01 = (1.0 - k0) * np01
    up11 = max(1.0e-6, np11 - k1 * np01)

    return (next_off, next_drift, up00, up01, up11, sqrt(max(0.0, up00)))
end
