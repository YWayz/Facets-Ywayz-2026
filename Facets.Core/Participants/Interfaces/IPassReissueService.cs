using Facets.Core.Participants.DTOs;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Participants.Interfaces;

public interface IPassReissueService
{
    Task<ResponseResult<PassReissueResultDto>> Reissue(PassReissueRequestDto request, CancellationToken token);
}
