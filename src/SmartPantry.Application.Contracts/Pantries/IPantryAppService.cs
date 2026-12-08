using System;
using System.Threading.Tasks;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;

namespace SmartPantry.Pantries;

public interface IPantryAppService : IApplicationService
{
    Task<PagedResultDto<PantryItemDto>> GetListAsync(
        PagedResultRequestDto input);

    Task<PantryItemDto> GetAsync(Guid id);

    Task<PantryItemDto> CreateAsync(CreatePantryItemDto input);

    Task<PantryItemDto> UpdateAsync(
        Guid id, UpdatePantryItemDto input);

    Task MarkAsConsumedAsync(Guid id);

    Task DeleteAsync(Guid id);
}
