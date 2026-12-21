import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { BaseService } from 'src/app/core/services/base.service';
import {
  GateCounts,
  GateRecentScan,
  GateScanRequest,
  GateScanResponse,
} from '../pass-ops/gate-scan/gate.models';

/**
 * Checkpoint C — gate entry/exit scan HTTP surface (base api/gate).
 *
 * Extends BaseService, so every call is routed through environment.baseEndPoint
 * and picks up the JWT bearer from the global TokenInterceptor (same mechanism
 * as every other authed admin screen).
 */
@Injectable({ providedIn: 'root' })
export class GateService extends BaseService {
  constructor() {
    super();
  }

  /** Records a scan. Always returns a structured 200 result; never throws on a bad pass. */
  scan(request: GateScanRequest): Observable<ResponseResult<GateScanResponse>> {
    return this.post<ResponseResult<GateScanResponse>>('gate/scan', request);
  }

  /** Most-recent scans for a gate, newest first. */
  getRecentScans(gate: string, take = 10): Observable<ResponseResult<GateRecentScan[]>> {
    return this.get<ResponseResult<GateRecentScan[]>>(
      `gate/scans/recent?gate=${encodeURIComponent(gate)}&take=${take}`
    );
  }

  /** Today's in/out tallies and the currently-inside count for a gate. */
  getCounts(gate: string): Observable<ResponseResult<GateCounts>> {
    return this.get<ResponseResult<GateCounts>>(`gate/counts?gate=${encodeURIComponent(gate)}`);
  }
}
