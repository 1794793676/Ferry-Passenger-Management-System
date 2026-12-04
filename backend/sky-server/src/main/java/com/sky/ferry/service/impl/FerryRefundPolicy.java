package com.sky.ferry.service.impl;

import com.sky.exception.BusinessException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;

/** Voluntary refunds only. Sailing cancellation always refunds the full fare. */
final class FerryRefundPolicy {
    private FerryRefundPolicy() {}

    static BigDecimal lateFee(BigDecimal fare) { return fare.multiply(new BigDecimal("0.20")).setScale(2, RoundingMode.HALF_UP); }
    static boolean chargesFee(LocalDateTime departure, LocalDateTime current) {
        if (!departure.isAfter(current)) {
            throw BusinessException.conflict("已发船，不能退票");
        }
        return departure.isBefore(current.plusHours(2));
    }
    static BigDecimal fee(BigDecimal fare, LocalDateTime departure, LocalDateTime current) {
        return chargesFee(departure, current)
                ? lateFee(fare)
                : new BigDecimal("0.00");
    }
}
