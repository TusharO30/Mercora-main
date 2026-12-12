package com.platform.ecommerce.inventory.service;

import com.platform.ecommerce.inventory.service.HoldBatchPlan.Line;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class HoldBatchPlanTest {

    private final UUID a = UUID.randomUUID();
    private final UUID b = UUID.randomUUID();

    @Test
    void mergesDuplicateProducts_keepingFirstSeenOrder() {
        List<Line> out = HoldBatchPlan.normalize(List.of(new Line(a, 2), new Line(b, 1), new Line(a, 3)));
        assertEquals(List.of(new Line(a, 5), new Line(b, 1)), out);
    }

    @Test
    void clampsQuantityPerLine() {
        assertEquals(HoldBatchPlan.MAX_QTY_PER_LINE, HoldBatchPlan.normalize(List.of(new Line(a, 9999))).get(0).quantity());
        assertEquals(HoldBatchPlan.MAX_QTY_PER_LINE,
                HoldBatchPlan.normalize(List.of(new Line(a, 90), new Line(a, 90))).get(0).quantity());
    }

    @Test
    void rejectsEmptyAndInvalidLines() {
        assertThrows(IllegalArgumentException.class, () -> HoldBatchPlan.normalize(List.of()));
        assertThrows(IllegalArgumentException.class, () -> HoldBatchPlan.normalize(null));
        assertThrows(IllegalArgumentException.class, () -> HoldBatchPlan.normalize(List.of(new Line(a, 0))));
        assertThrows(IllegalArgumentException.class, () -> HoldBatchPlan.normalize(List.of(new Line(null, 1))));
    }

    @Test
    void rejectsTooManyDistinctProducts() {
        List<Line> many = new ArrayList<>();
        for (int i = 0; i <= HoldBatchPlan.MAX_LINES; i++) many.add(new Line(UUID.randomUUID(), 1));
        assertThrows(IllegalArgumentException.class, () -> HoldBatchPlan.normalize(many));
    }

    @Test
    void isIdempotent() {
        List<Line> once = HoldBatchPlan.normalize(List.of(new Line(a, 2), new Line(a, 3), new Line(b, 1)));
        assertEquals(once, HoldBatchPlan.normalize(once));
    }
}
