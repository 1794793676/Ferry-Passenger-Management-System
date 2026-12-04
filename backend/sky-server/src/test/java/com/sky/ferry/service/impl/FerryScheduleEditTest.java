package com.sky.ferry.service.impl;

import com.sky.dto.FerryOperations.Route;
import com.sky.dto.FerryOperations.Vessel;
import com.sky.exception.BusinessException;
import com.sky.ferry.mapper.FerryScheduleMapper;
import org.junit.jupiter.api.Test;
import java.util.HashMap;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FerryScheduleEditTest {
    private final FerryScheduleMapper mapper = mock(FerryScheduleMapper.class);
    private final FerryScheduleServiceImpl service = new FerryScheduleServiceImpl(mapper);

    private Route route() {
        Route r = new Route();
        r.name="测试航线"; r.originPort="甲港"; r.destinationPort="乙港"; r.durationMinutes=60;
        Map<String,Object> old = new HashMap<>();
        old.put("name",r.name); old.put("originPort",r.originPort);
        old.put("destinationPort",r.destinationPort); old.put("durationMinutes",60);
        when(mapper.lockRoute(1)).thenReturn(old);
        return r;
    }
    private Vessel vessel() {
        Vessel v = new Vessel();
        v.name="测试船"; v.vesselType="STANDARD"; v.capacity=100;
        Map<String,Object> old = new HashMap<>(); old.put("capacity",100);
        when(mapper.lockVessel(1)).thenReturn(old);
        return v;
    }
    @Test void referencedRouteCannotChangeDestination() {
        Route r=route(); r.destinationPort="丙港";
        when(mapper.countReferencedSailings(1,true)).thenReturn(1L);
        assertThrows(BusinessException.class,()->service.saveRoute(1L,r));
        verify(mapper,never()).updateRoute(anyString(),anyString(),anyString(),anyInt(),any(),anyLong());
    }
    @Test void referencedRouteCannotChangeDuration() {
        Route r=route(); r.durationMinutes=120;
        when(mapper.countReferencedSailings(1,true)).thenReturn(1L);
        assertThrows(BusinessException.class,()->service.saveRoute(1L,r));
    }
    @Test void referencedRouteCannotChangeOrigin() {
        Route r=route(); r.originPort="丙港";
        when(mapper.countReferencedSailings(1,true)).thenReturn(1L);
        assertThrows(BusinessException.class,()->service.saveRoute(1L,r));
    }
    @Test void routeWithoutSailingsCanChangeDuration() {
        Route r=route(); r.durationMinutes=120;
        assertEquals(1L,service.saveRoute(1L,r));
        verify(mapper).updateRoute(r.name,r.originPort,r.destinationPort,120,null,1);
    }
    @Test void referencedRouteCanEditDescription() {
        Route r=route();r.description="新描述";
        when(mapper.countReferencedSailings(1,true)).thenReturn(1L);
        assertEquals(1L,service.saveRoute(1L,r));
    }
    @Test void unfinishedSailingPreventsShrink() {
        Vessel v=vessel();v.capacity=50;
        when(mapper.countUnfinishedSailings(1,false)).thenReturn(1L);
        assertThrows(BusinessException.class,()->service.saveVessel(1L,v));
        verify(mapper,never()).updateVessel(anyString(),anyString(),anyInt(),any(),anyLong());
        verify(mapper,never()).disableVesselSeats(anyLong());
    }
    @Test void unfinishedSailingPreventsExpansion() {
        Vessel v=vessel();v.capacity=120;
        when(mapper.countUnfinishedSailings(1,false)).thenReturn(1L);
        assertThrows(BusinessException.class,()->service.saveVessel(1L,v));
    }
    @Test void sameCapacityAllowsDescriptionEdit() {
        Vessel v=vessel();v.description="新描述";
        when(mapper.countUnfinishedSailings(1,false)).thenReturn(1L);
        assertEquals(1L,service.saveVessel(1L,v));
        verify(mapper,never()).disableVesselSeats(anyLong());
    }
    @Test void noUnfinishedSailingAllowsCapacityEdit() {
        Vessel v=vessel();v.capacity=50;
        assertEquals(1L,service.saveVessel(1L,v));
        verify(mapper).disableVesselSeats(1);
        verify(mapper,times(50)).saveVesselSeat(eq(1L),anyString());
    }
}
