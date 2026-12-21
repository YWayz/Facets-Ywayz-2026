import { Component, inject } from '@angular/core';
import { TeamMemberPassTemplateModel } from '../../models/team-member-pass-template.model';
import { ActivatedRoute, Params } from '@angular/router';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { TeamMemberPassService } from '../../services/team-member-pass.service';
import { SafeUrl } from '@angular/platform-browser';
import { ErrorResponse } from 'src/app/core/models/error-response.model';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { CommonModule } from '@angular/common';
import { QRCodeModule } from 'angularx-qrcode';
import { fabric } from "fabric";
import { SharedModule } from 'src/app/shared/shared.module';
import { appConstant } from 'src/app/core/extensions/app-constants';

/** The pass is drawn at this many times its size and printed from that picture, so text and the QR code print sharp. */
const PRINT_SCALE = 3;
/** The QR code is made this many pixels wide, whatever size the template shows it at. */
const QR_PIXELS = 600;
/** One clean typeface for the whole pass (the designer's own defaults are Arial and the browser's serif). */
const PASS_FONT = 'Jost';

/**
 * Team member pass. The layout is whatever was saved on the Pass Template screen (positions, sizes, colours of the values); this screen only
 * fills it in and prints it. The QR code carries what team member passes have always carried (the event and the team member), which is what
 * the gate's Pass Verification screen reads.
 */
@Component({
  selector: 'facets-team-member-pass-generation',
  templateUrl: './team-member-pass-generation.component.html',
  styleUrls: ['./team-member-pass-generation.component.scss'],
  standalone: true,
  imports: [SharedModule, CommonModule, QRCodeModule]
})
export class TeamMemberPassGenerationComponent {
  isBlocked = false;
  // Stays on screen (the toast disappears after a few seconds) so a pass that could not be prepared is never a silent blank page.
  errorMessage = '';
  // True once the pass is drawn: Print stays off until then, so a blank pass is never printed.
  isPassReady = false;
  qrCodeSrc: string;
  teamMemberId: string;
  eventDateId: string;
  passVerificationJson: string;

  teamMemberPassTemplateModel = new TeamMemberPassTemplateModel();

  activatedRoute = inject(ActivatedRoute);
  teamMemberPassService = inject(TeamMemberPassService);
  toasterService = inject(ToasterService);

  private canvasFront: any;

  constructor() {
    this.activatedRoute.params.subscribe({
      next: (params: Params) => {
        this.teamMemberId = params['teamMemberId'];
        if (this.teamMemberId != undefined)
          this.passVerificationJson = JSON.stringify({ eventId: localStorage.getItem(appConstant.selectedEventId), teamMemberId: this.teamMemberId, type: 'teamMember' });
      }
    });
  }

  getTeamMemberPassTemplate(teamMemberId: string) {
    this.isBlocked = true;
    this.errorMessage = '';
    this.isPassReady = false;
    this.teamMemberPassService.getTemplate(teamMemberId)
      .subscribe({
        next: (res: ResponseResult<TeamMemberPassTemplateModel>) => {
          this.teamMemberPassTemplateModel = res.data;
          this.draw().catch(() => {
            this.isBlocked = false;
            this.errorMessage = 'The pass could not be drawn. Please try again, or ask for help if it keeps failing.';
          });
        },
        error: (err: ErrorResponse) => {
          this.isBlocked = false;
          this.errorMessage = this.describeError(err);
          this.toasterService.error(err);
        }
      });
  }

  /** Fills the saved layout in and draws it. */
  private async draw(): Promise<void> {
    const model = this.teamMemberPassTemplateModel;

    await this.loadFonts();

    if (this.canvasFront) { this.canvasFront.dispose(); }

    this.canvasFront = new fabric.Canvas(document.getElementById('canvasFront') as any);
    this.canvasFront.setDimensions({ height: model.height, width: model.width });
    this.canvasFront.backgroundColor = '#ffffff';

    const template = JSON.parse(model.template);

    this.fillQrCode(template.objects);
    this.fillCategoryAndName(template.objects, model);
    this.tidyText(template.objects, model.width);

    await new Promise<void>((resolve) => this.canvasFront.loadFromJSON(JSON.stringify(template), () => resolve()));
    this.canvasFront.renderAll();

    model.template = JSON.stringify(template);
    this.isBlocked = false;
    this.isPassReady = true;
  }

  /** Waits (a few seconds at most) for the pass typeface, so the canvas does not draw with a stand-in. */
  private async loadFonts(): Promise<void> {
    try {
      const fonts = (document as any).fonts;
      if (!fonts?.load) { return; }
      await Promise.race([
        Promise.all([`400 16px "${PASS_FONT}"`, `500 16px "${PASS_FONT}"`, `600 16px "${PASS_FONT}"`, `700 16px "${PASS_FONT}"`].map(f => fonts.load(f))),
        new Promise(resolve => setTimeout(resolve, 3000))
      ]);
    } catch { /* the pass is drawn with the fallback typeface */ }
  }

  /**
   * The QR code picture in the saved layout is a stand-in picture (named qr-code.png, on whichever site the layout was designed on); it is
   * replaced by the real code, made large so it prints sharp, and shown at the size and place the layout gives it.
   */
  private fillQrCode(objects: any[]) {
    objects.filter((o: any) => o.type == 'image' && typeof o.src === 'string' && o.src.toLowerCase().endsWith('assets/images/qr-code.png'))
      .forEach((img: any) => {
        const shown = Math.min((img.width ?? 100) * (img.scaleX ?? 1), (img.height ?? 100) * (img.scaleY ?? 1));
        img.src = this.qrCodeSrc;
        img.width = QR_PIXELS;
        img.height = QR_PIXELS;
        img.scaleX = shown / QR_PIXELS;
        img.scaleY = shown / QR_PIXELS;
      });
  }

  /** The category band takes the category's colour (readable text on light colours too); the name is made to fit its box. */
  private fillCategoryAndName(objects: any[], model: TeamMemberPassTemplateModel) {
    const textColour = this.readableOn(model.passCategoryColor);

    objects.filter((f: any) => f.type == 'group').forEach((group: any) => {
      const passCategoryObj = group.objects.find((f: any) => f.type == 'text' && f.text == 'Pass Category');

      if (passCategoryObj) {
        passCategoryObj.fill = textColour;
        passCategoryObj.text = model.passCategoryName.toUpperCase();

        const shapeObj = group.objects.filter((f: any) => f.type == 'rect')[0];
        if (shapeObj) { shapeObj.fill = model.passCategoryColor; }
      }

      const fullNameObj = group.objects.find((f: any) => f.type == 'text' && f.text == 'Full Name');
      if (fullNameObj) { fullNameObj.text = model.fullName; }
    });
  }

  /** One typeface for everything, and any text that is too wide for its place is made smaller until it fits. */
  private tidyText(objects: any[], canvasWidth: number) {
    const tidy = (text: any, maxWidth: number) => {
      text.fontFamily = PASS_FONT;
      if (text.fontWeight === '' || text.fontWeight === undefined) { text.fontWeight = '500'; }

      const probe = new fabric.Text(String(text.text ?? ''), { fontFamily: PASS_FONT, fontWeight: text.fontWeight, fontSize: text.fontSize ?? 14, charSpacing: text.charSpacing ?? 0 });
      let size = text.fontSize ?? 14;

      while (probe.width! * (text.scaleX ?? 1) > maxWidth && size > 8) {
        size -= 1;
        probe.set('fontSize', size);
      }
      text.fontSize = size;
    };

    objects.forEach((o: any) => {
      if (o.type == 'text') {
        tidy(o, Math.max(40, canvasWidth - (o.left ?? 0) - 8));
      } else if (o.type == 'group') {
        const box = o.objects.find((g: any) => g.type == 'rect');
        const boxWidth = ((box?.width ?? o.width) * (o.scaleX ?? 1)) - 16;

        o.objects.filter((g: any) => g.type == 'text').forEach((t: any) => tidy(t, boxWidth));
      }
    });
  }

  /** White text on a dark colour, dark text on a light one. */
  private readableOn(colour: string): string {
    const probe = document.createElement('canvas').getContext('2d');
    if (!probe) { return 'white'; }
    probe.fillStyle = '#000000';
    probe.fillStyle = colour;
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(probe.fillStyle as string);
    if (!m) { return 'white'; }
    const luminance = (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) / 255;
    return luminance > 0.62 ? '#0B2240' : 'white';
  }

  private describeError(err: ErrorResponse): string {
    const first = err?.errors?.[0];
    const detail = first?.value?.[0];
    return detail && first?.key !== 'InternalServerError'
      ? detail
      : 'The pass could not be prepared. Check that this team member has a photo that can be opened, then try again.';
  }

  onChangeURL(url: SafeUrl) {
    this.qrCodeSrc = (url as any).changingThisBreaksApplicationSecurity;
    if (this.teamMemberId != undefined)
      this.getTeamMemberPassTemplate(this.teamMemberId);
  }

  print() {
    if (!this.isPassReady) { return; }

    // The pass is printed from a large picture of the canvas, shown at the pass's real size (width and height in millimetres).
    const dataUrl = this.canvasFront.toDataURL({ format: 'png', multiplier: PRINT_SCALE });
    const widthMm = (this.teamMemberPassTemplateModel.width * 25.4 / 96).toFixed(1);
    const heightMm = (this.teamMemberPassTemplateModel.height * 25.4 / 96).toFixed(1);

    let windowContent = '<!DOCTYPE html>';
    windowContent += '<html>';
    windowContent += `<head><title>Print Pass</title><style>@page{size:${widthMm}mm ${heightMm}mm;margin:0}html,body{margin:0;padding:0}img{display:block;width:${widthMm}mm;height:${heightMm}mm}</style></head>`;
    windowContent += '<body onload="window.print();">';
    windowContent += '<img src="' + dataUrl + '">';
    windowContent += '</body>';
    windowContent += '</html>';

    const printWin = window.open('', '');

    if (!printWin) {
      this.errorMessage = 'The print window was blocked. Allow pop-ups for this site, then press Print again.';
      return;
    }

    printWin.document.open();
    printWin.document.write(windowContent);
    printWin.document.close();
  }
}
