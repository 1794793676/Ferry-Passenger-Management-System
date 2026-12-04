package com.sky.ferry.service.impl;

import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import static org.junit.jupiter.api.Assertions.*;

class FerryRefundPolicyTest {
    private final LocalDateTime departure = LocalDateTime.of(2030, 1, 2, 12, 0);
    @Test void exactlyTwoHoursIsFree() {
        assertEquals(new BigDecimal("0.00"), FerryRefundPolicy.fee(new BigDecimal("100.00"), departure, departure.minusHours(2)));
    }
    @Test void insideTwoHoursChargesTwentyPercent() {
        assertEquals(new BigDecimal("20.00"), FerryRefundPolicy.fee(new BigDecimal("100.00"), departure, departure.minusHours(2).plusNanos(1000)));
    }
    @Test void roundsPerTicketToCents() {
        assertEquals(new BigDecimal("17.78"), FerryRefundPolicy.fee(new BigDecimal("88.88"), departure, departure.minusMinutes(1)));
    }
    @Test void atDepartureCannotRefund() {
        assertThrows(RuntimeException.class, () -> FerryRefundPolicy.fee(BigDecimal.TEN, departure, departure));
    }
    @Test void afterDepartureCannotRefund() {
        assertThrows(RuntimeException.class, () -> FerryRefundPolicy.fee(BigDecimal.TEN, departure, departure.plusSeconds(1)));
    }
}
